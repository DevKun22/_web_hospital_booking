"use client";

import { FormEvent, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import {
  DsButton,
  DsDataTable,
  DsEmptyState,
  DsField,
  DsInput,
  DsKeyValue,
  DsNotice,
  DsPageHeader,
  DsEditDialog,
  DsPanel,
  DsSelect,
  DsStatusPill,
  DsTabs,
  DsTextarea,
  DsToolbar,
  type DsColumn,
  useActionToast,
  useConfirm,
} from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { LIMIT } from "@/lib/person-fields";
import { useAuth } from "@/lib/auth";
import { useDashboardDepartments } from "@/lib/dashboard-departments-query";
import { useDashboardDoctors, useDashboardDoctorUsers } from "@/lib/dashboard-doctors-query";
import { can } from "@/lib/permissions";
import { formatCurrency } from "@/lib/format";
import { formatMoneyInput, parseMoneyInput } from "@/lib/money-input";
import { queryKeys } from "@/lib/query-keys";
import { StringListEditor, TimelineEditor, cleanStrings, cleanTimeline } from "@/components/dashboard/content-editors";
import type { DoctorProfile, TimelineEntry } from "@/lib/types";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { SmartImage } from "@/components/ui/smart-image";

// Bác sĩ: danh sách bên trái; chọn một hồ sơ hoặc bấm "Tạo hồ sơ" thì biểu mẫu mở cạnh danh sách, không che nội dung.

type DoctorForm = {
  userId: string;
  departmentId: string;
  title: string;
  specialization: string;
  experience: string;
  consultationFee: string;
  bio: string;
  motto: string;
  expertise: string[];
  memberships: string[];
  careerTimeline: TimelineEntry[];
  isAvailable: boolean;
};

const emptyForm: DoctorForm = { userId: "", departmentId: "", title: "", specialization: "", experience: "", consultationFee: "0", bio: "", motto: "", expertise: [], memberships: [], careerTimeline: [], isAvailable: true };

const availabilityTabs = [
  { id: "", label: "Tất cả" },
  { id: "true", label: "Sẵn sàng khám" },
  { id: "false", label: "Tạm ngừng" },
];

const toForm = (doctor: DoctorProfile): DoctorForm => ({
  userId: doctor.user.id,
  departmentId: doctor.department.id,
  title: doctor.title || "",
  specialization: doctor.specialization || "",
  experience: doctor.experience === null ? "" : String(doctor.experience),
  consultationFee: String(doctor.consultationFee || 0),
  bio: doctor.bio || "",
  motto: doctor.motto || "",
  expertise: doctor.expertise ?? [],
  memberships: doctor.memberships ?? [],
  careerTimeline: doctor.careerTimeline ?? [],
  isAvailable: doctor.isAvailable,
});

// Phần giới thiệu hiện công khai ngay khi lưu nên chỉ gửi khi người lưu có quyền duyệt.
const introPayload = (form: DoctorForm) => ({
  bio: form.bio.trim() || null,
  motto: form.motto.trim() || null,
  expertise: cleanStrings(form.expertise),
  memberships: cleanStrings(form.memberships),
  careerTimeline: cleanTimeline(form.careerTimeline),
});

const buildCreatePayload = (form: DoctorForm, withIntro: boolean) => ({
  userId: form.userId,
  departmentId: form.departmentId,
  title: form.title.trim() || null,
  specialization: form.specialization.trim() || null,
  experience: form.experience === "" ? undefined : Number(form.experience),
  consultationFee: form.consultationFee === "" ? undefined : Number(form.consultationFee),
  ...(withIntro ? introPayload(form) : {}),
  isAvailable: form.isAvailable,
});

const buildUpdatePayload = (form: DoctorForm, withIntro: boolean) => ({
  departmentId: form.departmentId,
  title: form.title.trim() || null,
  specialization: form.specialization.trim() || null,
  experience: form.experience === "" ? null : Number(form.experience),
  consultationFee: form.consultationFee === "" ? 0 : Number(form.consultationFee),
  ...(withIntro ? introPayload(form) : {}),
  isAvailable: form.isAvailable,
});


const displayName = (doctor: DoctorProfile) => [doctor.title, doctor.user.fullName].filter(Boolean).join(" ");

function Avatar({ doctor }: { doctor: DoctorProfile }) {
  return doctor.user.avatar ? (
    <SmartImage src={doctor.user.avatar} alt="" loading="lazy" decoding="async" style={{ width: 36, height: 36, borderRadius: 6, objectFit: "cover", flex: "none" }} />
  ) : (
    <span
      aria-hidden="true"
      style={{ width: 36, height: 36, borderRadius: 6, flex: "none", display: "inline-flex", alignItems: "center", justifyContent: "center", background: "var(--ds-sunken)", color: "var(--ds-accent)", fontWeight: 600 }}
    >
      {doctor.user.fullName.slice(0, 1).toUpperCase()}
    </span>
  );
}

type PaneState = { kind: "new" } | { kind: "edit"; id: string } | null;

export default function DoctorsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [isAvailable, setIsAvailable] = useState("");
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pane, setPane] = useState<PaneState>(null);
  const confirm = useConfirm();
  const [form, setForm] = useState<DoctorForm>(emptyForm);

  const canWrite = can(user, "catalog.manage");
  const canDelete = can(user, "catalog.delete");
  const canWriteIntro = canWrite && can(user, "profile.review");

  // Gõ đến đâu lọc đến đó (chờ ngừng gõ một chút rồi mới gọi máy chủ).
  const term = useDebouncedValue(search.trim());
  const query = useMemo(() => ({ search: term || undefined, departmentId: departmentId || undefined, isAvailable: isAvailable || undefined, page, limit: 10 }), [departmentId, isAvailable, page, term]);
  const departmentQuery = useMemo(() => ({ isActive: "true", limit: 100 }), []);
  const doctorUsersQuery = useMemo(() => ({ role: "DOCTOR", isActive: "true", limit: 100 }), []);
  const doctorsQuery = useDashboardDoctors(query);
  const departmentsQuery = useDashboardDepartments(departmentQuery);
  const doctorUsersResult = useDashboardDoctorUsers(doctorUsersQuery, can(user, "user.manage"));
  const doctors = doctorsQuery.data?.items ?? [];
  const departments = departmentsQuery.data?.items ?? [];
  const doctorUsers = doctorUsersResult.data?.items ?? [];
  const pagination = doctorsQuery.data?.pagination ?? { page, limit: 10, total: 0, totalPages: 1 };
  const queryError = doctorsQuery.error || departmentsQuery.error || doctorUsersResult.error;
  const queryErrorMessage = queryError ? (queryError instanceof Error ? queryError.message : "Không tải được dữ liệu bác sĩ") : "";
  const editing = pane?.kind === "edit" ? doctors.find((item) => item.id === pane.id) ?? null : null;
  const open = pane?.kind === "new" ? canWrite : pane?.kind === "edit" && Boolean(editing);

  const invalidateDoctors = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["dashboard", "doctors"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard", "users"] }),
      queryClient.invalidateQueries({ queryKey: ["public", "doctors"] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.publicBootstrap() }),
    ]);
  };

  // Kết quả thao tác hiện thành thông báo nổi ở góc trên phải; lỗi tải dữ liệu vẫn hiện trong trang vì cần giữ lại.
  useActionToast({ notice, error, clear: () => { setNotice(""); setError(""); } });

  const startCreate = () => {
    setForm(emptyForm);
    setError("");
    setPane({ kind: "new" });
  };

  const openDoctor = (doctor: DoctorProfile) => {
    setForm(toForm(doctor));
    setError("");
    setPane({ kind: "edit", id: doctor.id });
  };

  const closePane = () => {
    setPane(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canWrite) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      if (pane?.kind === "edit") {
        await apiRequest<DoctorProfile>(`/dashboard/doctors/${pane.id}`, { method: "PATCH", body: buildUpdatePayload(form, canWriteIntro) });
        setNotice("Đã cập nhật hồ sơ bác sĩ");
      } else {
        await apiRequest<DoctorProfile>("/dashboard/doctors", { method: "POST", body: buildCreatePayload(form, canWriteIntro) });
        setNotice("Đã tạo hồ sơ bác sĩ");
        closePane();
      }
      await invalidateDoctors();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu được hồ sơ bác sĩ");
    } finally {
      setSaving(false);
    }
  };

  const handleAvailability = async (doctor: DoctorProfile) => {
    if (!canWrite) return;

    setError("");
    setNotice("");

    setSaving(true);
    try {
      await apiRequest<DoctorProfile>(`/dashboard/doctors/${doctor.id}/availability`, { method: "PATCH", body: { isAvailable: !doctor.isAvailable } });
      setNotice(doctor.isAvailable ? "Đã tạm ngừng nhận lịch" : "Đã sẵn sàng nhận lịch");
      if (pane?.kind === "edit" && pane.id === doctor.id) setForm((current) => ({ ...current, isAvailable: !doctor.isAvailable }));
      await invalidateDoctors();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không cập nhật được trạng thái");
    } finally {
      setSaving(false);
    }
  };

  const askDelete = async () => {
    if (!(await confirm({ title: `Xóa hồ sơ bác sĩ ${editing?.user.fullName ?? ""}?`, message: "Hồ sơ bác sĩ sẽ bị xóa. Không hoàn tác được.", confirmLabel: "Xóa", tone: "danger" }))) return;
    await handleDelete();
  };

  const handleDelete = async () => {
    if (!editing || !canDelete) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      await apiRequest<DoctorProfile>(`/dashboard/doctors/${editing.id}`, { method: "DELETE" });
      setNotice("Đã xóa hồ sơ bác sĩ");
      closePane();
      await invalidateDoctors();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không xóa được hồ sơ bác sĩ");
    } finally {
      setSaving(false);
    }
  };

  const doctorUserOptions = doctorUsers.filter((doctorUser) =>
    editing ? doctorUser.id === editing.user.id || !doctors.some((doctor) => doctor.user.id === doctorUser.id) : !doctors.some((doctor) => doctor.user.id === doctorUser.id),
  );

  const columns: DsColumn<DoctorProfile>[] = [
    {
      key: "doctor",
      header: "Bác sĩ",
      cell: (row) => (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar doctor={row} />
          <div>
            <strong>{displayName(row)}</strong>
            <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>{row.user.phone || row.user.email || "Chưa có liên hệ"}</div>
          </div>
        </div>
      ),
    },
    { key: "department", header: "Chuyên khoa", cell: (row) => row.department.name },
    {
      key: "spec",
      header: "Chuyên môn",
      cell: (row) => (
        <div>
          {row.specialization || "-"}
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>{row.experience ?? 0} năm kinh nghiệm</div>
        </div>
      ),
    },
    { key: "fee", header: "Phí khám", align: "num", cell: (row) => formatCurrency(row.consultationFee) },
    { key: "schedule", header: "Lịch", cell: (row) => `${row._count.schedules} lịch / ${row._count.timeSlots} khung giờ` },
    { key: "status", header: "Trạng thái", cell: (row) => <DsStatusPill tone={row.isAvailable ? "good" : "neutral"}>{row.isAvailable ? "Sẵn sàng" : "Tạm ngừng"}</DsStatusPill> },
  ];

  const list = (
    <DsPanel flush>
      <form onSubmit={(event) => event.preventDefault()} aria-label="Lọc bác sĩ">
        <DsToolbar>
          <div style={{ minWidth: 180, flex: "1 1 240px" }}>
            <DsInput
              aria-label="Tìm bác sĩ"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Gõ tên, SĐT, học hàm hoặc chuyên môn để lọc"
            />
          </div>
          <div style={{ minWidth: 160, flex: "0 1 220px" }}>
            <DsSelect
              aria-label="Lọc theo chuyên khoa"
              value={departmentId}
              onChange={(event) => {
                setDepartmentId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả chuyên khoa</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </DsSelect>
          </div>
          {canWrite ? (
            <DsButton variant="primary" onClick={startCreate}>
              <Plus aria-hidden="true" />
              Tạo hồ sơ
            </DsButton>
          ) : null}
        </DsToolbar>
      </form>
      <DsTabs
        label="Lọc bác sĩ theo trạng thái nhận lịch"
        items={availabilityTabs}
        value={isAvailable}
        onChange={(id) => {
          setIsAvailable(id);
          setPage(1);
        }}
      />
      {open ? (
        doctors.length ? (
          <div role="listbox" aria-label="Danh sách bác sĩ">
            {doctors.map((doctor) => (
              <button key={doctor.id} type="button" role="option" className="ds-listrow" aria-selected={pane?.kind === "edit" && pane.id === doctor.id} onClick={() => openDoctor(doctor)}>
                <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: 1 }}>
                  <Avatar doctor={doctor} />
                  <span className="ds-listrow__main">
                    <strong>{displayName(doctor)}</strong>
                    <small>{doctor.department.name}</small>
                  </span>
                </span>
                <DsStatusPill tone={doctor.isAvailable ? "good" : "neutral"}>{doctor.isAvailable ? "Sẵn sàng" : "Tạm ngừng"}</DsStatusPill>
              </button>
            ))}
          </div>
        ) : (
          <DsEmptyState title="Chưa có hồ sơ bác sĩ phù hợp" />
        )
      ) : (
        <DsDataTable
          caption="Danh sách bác sĩ"
          columns={columns}
          rows={doctors}
          rowKey={(row) => row.id}
          loading={doctorsQuery.isLoading}
          emptyTitle="Chưa có hồ sơ bác sĩ phù hợp"
          emptyDescription={canWrite ? "Đổi bộ lọc hoặc bấm Tạo hồ sơ." : undefined}
          onRowClick={openDoctor}
        />
      )}
      <div className="ds-pager">
        <span>
          {pagination.total} bác sĩ · trang {pagination.page}/{pagination.totalPages || 1}
        </span>
        <span style={{ display: "flex", gap: 8 }}>
          <DsButton disabled={page <= 1} onClick={() => setPage((current) => Math.max(current - 1, 1))}>
            Trước
          </DsButton>
          <DsButton disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)}>
            Sau
          </DsButton>
        </span>
      </div>
    </DsPanel>
  );

  const paneNode = open ? (
    <DsEditDialog size="wide"
      title={editing ? displayName(editing) : "Tạo hồ sơ bác sĩ"}
      badge={editing ? <DsStatusPill tone={editing.isAvailable ? "good" : "neutral"}>{editing.isAvailable ? "Sẵn sàng" : "Tạm ngừng"}</DsStatusPill> : undefined}
      onClose={closePane}
    >
      <form onSubmit={handleSubmit} className="ds-form-2col" aria-label={editing ? "Cập nhật hồ sơ bác sĩ" : "Tạo hồ sơ bác sĩ"}>
        {editing ? (
          <DsKeyValue
            items={[
              { label: "Tài khoản", value: `${editing.user.fullName} (${editing.user.phone || editing.user.email || editing.user.id})` },
              { label: "Lịch làm việc", value: `${editing._count.schedules} lịch mẫu / ${editing._count.timeSlots} khung giờ` },
            ]}
          />
        ) : (
          <>
            <p className="ds-hint" style={{ margin: 0 }}>
              Chọn tài khoản có vai trò Bác sĩ đã tạo ở mục Người dùng, sau đó gắn chuyên khoa và thông tin chuyên môn.
            </p>
            <DsField label="Tài khoản bác sĩ" htmlFor="dr-user" required>
              {can(user, "user.manage") ? (
                <DsSelect id="dr-user" value={form.userId} required onChange={(event) => setForm((current) => ({ ...current, userId: event.target.value }))}>
                  <option value="">Chọn tài khoản bác sĩ</option>
                  {doctorUserOptions.map((doctorUser) => (
                    <option key={doctorUser.id} value={doctorUser.id}>
                      {doctorUser.fullName} - {doctorUser.phone || doctorUser.email || doctorUser.id}
                    </option>
                  ))}
                </DsSelect>
              ) : (
                <DsInput id="dr-user" value={form.userId} required placeholder="Nhập mã tài khoản bác sĩ" onChange={(event) => setForm((current) => ({ ...current, userId: event.target.value }))} />
              )}
            </DsField>
          </>
        )}
        <DsField label="Chuyên khoa" htmlFor="dr-dept" required>
          <DsSelect id="dr-dept" value={form.departmentId} required disabled={!canWrite} onChange={(event) => setForm((current) => ({ ...current, departmentId: event.target.value }))}>
            <option value="">Chọn chuyên khoa</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </DsSelect>
        </DsField>
        <div className="ds-grid-fields">
          <DsField label="Học hàm / chức danh" htmlFor="dr-title">
            <DsInput id="dr-title" maxLength={LIMIT.short} value={form.title} placeholder="BS.CKII" disabled={!canWrite} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} />
          </DsField>
          <DsField label="Năm kinh nghiệm" htmlFor="dr-exp">
            <DsInput id="dr-exp" maxLength={2} inputMode="numeric" value={form.experience} disabled={!canWrite} onChange={(event) => setForm((current) => ({ ...current, experience: event.target.value.replace(/\D/g, "") }))} />
          </DsField>
        </div>
        <DsField label="Chuyên môn" htmlFor="dr-spec">
          <DsInput id="dr-spec" maxLength={LIMIT.title} value={form.specialization} placeholder="Tim mạch, nội tổng quát..." disabled={!canWrite} onChange={(event) => setForm((current) => ({ ...current, specialization: event.target.value }))} />
        </DsField>
        <DsField label="Phí khám" htmlFor="dr-fee" hint={form.consultationFee ? `Tương đương ${formatCurrency(Number(form.consultationFee))}` : "Ví dụ: 150.000"}>
          <DsInput id="dr-fee" maxLength={13} inputMode="numeric" value={formatMoneyInput(form.consultationFee)} placeholder="150.000" disabled={!canWrite} onChange={(event) => setForm((current) => ({ ...current, consultationFee: parseMoneyInput(event.target.value) }))} />
        </DsField>
        <DsField label="Giới thiệu" htmlFor="dr-bio" hint={canWrite && !canWriteIntro ? "Bác sĩ tự soạn phần giới thiệu và gửi quản trị duyệt." : undefined}>
          <DsTextarea id="dr-bio" maxLength={4000} rows={4} value={form.bio} disabled={!canWriteIntro} onChange={(event) => setForm((current) => ({ ...current, bio: event.target.value }))} />
        </DsField>
        <DsField label="Tâm niệm nghề nghiệp" htmlFor="dr-motto" hint={canWriteIntro ? "Một câu do bác sĩ chọn. Lưu ở đây là hiển thị ngay, không qua bước duyệt." : "Một câu do bác sĩ chọn."}>
          <DsInput id="dr-motto" maxLength={300} value={form.motto} disabled={!canWriteIntro} onChange={(event) => setForm((current) => ({ ...current, motto: event.target.value }))} />
        </DsField>
        <StringListEditor id="dr-expertise" label="Lĩnh vực chuyên sâu" values={form.expertise} onChange={(expertise) => setForm((current) => ({ ...current, expertise }))} addLabel="Thêm lĩnh vực" itemLabel="lĩnh vực" disabled={!canWriteIntro} />
        <StringListEditor id="dr-memberships" label="Hiệp hội chuyên môn" values={form.memberships} onChange={(memberships) => setForm((current) => ({ ...current, memberships }))} addLabel="Thêm hiệp hội" itemLabel="hiệp hội" disabled={!canWriteIntro} />
        <TimelineEditor id="dr-career" values={form.careerTimeline} onChange={(careerTimeline) => setForm((current) => ({ ...current, careerTimeline }))} disabled={!canWriteIntro} />
        <label className="ds-check" style={{ cursor: canWrite ? "pointer" : "default" }}>
          <input type="checkbox" checked={form.isAvailable} disabled={!canWrite} onChange={(event) => setForm((current) => ({ ...current, isAvailable: event.target.checked }))} style={{ marginTop: 3 }} />
          <span>
            <strong>Sẵn sàng nhận lịch</strong>
            <small style={{ display: "block", color: "var(--ds-muted)" }}>Bác sĩ tạm ngừng không nhận lịch hẹn mới.</small>
          </span>
        </label>
        {canWrite ? (
          <div className="ds-form-actions">
            {editing ? (
              <DsButton disabled={saving} onClick={() => void handleAvailability(editing)}>{editing.isAvailable ? "Tạm ngừng nhận lịch" : "Mở lại nhận lịch"}</DsButton>
            ) : null}
            <DsButton onClick={closePane}>Đóng</DsButton>
            <DsButton type="submit" variant="primary" disabled={saving || !form.departmentId || (!editing && !form.userId)}>
              {saving ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Tạo hồ sơ"}
            </DsButton>
          </div>
        ) : null}
        {editing && canDelete ? (
          <div>
              <DsButton variant="ghost" disabled={saving} onClick={() => void askDelete()}>
                Xóa hồ sơ
              </DsButton>
            </div>
        ) : null}
      </form>
    </DsEditDialog>
  ) : null;

  return (
    <>
      <DsPageHeader title="Bác sĩ" description="Hồ sơ chuyên môn, chuyên khoa, phí khám và trạng thái nhận lịch" />
      <div style={{ display: "grid", gap: 12, marginBottom: 16 }}>
        {queryErrorMessage ? <DsNotice tone="bad">{queryErrorMessage}</DsNotice> : null}
      </div>
      {list}
      {paneNode}
    </>
  );
}
