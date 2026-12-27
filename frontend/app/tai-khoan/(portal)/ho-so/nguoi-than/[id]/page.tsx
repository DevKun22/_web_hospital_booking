"use client";

import { CheckedField } from "@/components/patient/checked-field";
import { HealthSection, InsuranceSection } from "@/components/patient/health-parts";
import { useRef, useState, type FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { VietnamDateInput } from "@/components/ui/vietnam-date-input";
import { PatientEmptyState, PatientPageError, PatientPageHeader, PatientPageLoading } from "@/components/patient/patient-page-ui";
import { useMutationToast } from "@/components/patient/patient-toast";
import { FIELD_CLASS, FormSection, PersonSwitcher, SaveBar } from "@/components/patient/profile-parts";
import { DEPENDENT_RELATIONSHIPS } from "@/features/booking/model";
import { useArchiveDependent, usePatientDependent, useUpdateDependent } from "@/features/portal/hooks";
import type { PatientDependent } from "@/lib/patient-portal-types";
import { getVietnamYesterdayDateInput } from "@/lib/date";
import { changedFields, citizenIdError, cleanCitizenId, LIMIT, MIN_BIRTH_DATE, personNameError } from "@/lib/person-fields";
import { changesHealth, HEALTH_CONSENT_VERSION, missingPersonInfo } from "@/lib/person-health";

type Draft = {
  fullName: string; relationship: string; dateOfBirth: string; gender: string; cccd: string; address: string;
  hasBHYT: boolean; healthInsuranceCode: string; registeredHospital: string;
  allergies: string; medicalHistory: string; familyHistory: string;
};

const nullable = (value: string) => value.trim() || null;
const draftFromDependent = (dependent: PatientDependent): Draft => ({
  fullName: dependent.fullName || "",
  relationship: dependent.relationship || "OTHER",
  dateOfBirth: dependent.dateOfBirth?.slice(0, 10) || "",
  gender: dependent.gender || "",
  cccd: dependent.cccd || "",
  address: dependent.address || "",
  hasBHYT: dependent.hasBHYT,
  healthInsuranceCode: dependent.healthInsuranceCode || "",
  registeredHospital: dependent.registeredHospital || "",
  allergies: dependent.allergies || "",
  medicalHistory: dependent.medicalHistory || "",
  familyHistory: dependent.familyHistory || "",
});

// Email và số điện thoại lấy từ tài khoản khi đặt lịch, nên không gửi hai trường này.
const dependentPayload = (draft: Draft) => ({
  fullName: draft.fullName.trim(),
  relationship: draft.relationship,
  dateOfBirth: nullable(draft.dateOfBirth),
  gender: draft.gender || null,
  cccd: nullable(draft.cccd),
  address: nullable(draft.address),
  hasBHYT: draft.hasBHYT,
  healthInsuranceCode: draft.hasBHYT ? nullable(draft.healthInsuranceCode) : null,
  registeredHospital: draft.hasBHYT ? nullable(draft.registeredHospital) : null,
  allergies: nullable(draft.allergies),
  medicalHistory: nullable(draft.medicalHistory),
  familyHistory: nullable(draft.familyHistory),
});

function DependentForm({ dependent }: { dependent: PatientDependent }) {
  const router = useRouter();
  const [initial] = useState(() => draftFromDependent(dependent));
  const [draft, setDraft] = useState<Draft>(initial);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [healthConsent, setHealthConsent] = useState(false);
  const personal = useRef<HTMLDivElement>(null);
  const update = useUpdateDependent(dependent.id);
  useMutationToast(update, { success: "Đã cập nhật hồ sơ người thân.", fallbackError: "Không thể cập nhật hồ sơ." });
  const archive = useArchiveDependent();
  useMutationToast(archive, { success: "Đã ngừng quản lý hồ sơ.", fallbackError: "Không thể ngừng quản lý hồ sơ." });
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const needsConsent = dependent.consentVersion !== HEALTH_CONSENT_VERSION && changesHealth(draft, initial);
  const missing = missingPersonInfo(draft);
  const patch = (next: Partial<Draft>) => setDraft((current) => ({ ...current, ...next }));
  const fillMissing = () => {
    const field = personal.current?.querySelector<HTMLElement>(`[data-field="${missing[0]}"] :is(input, select)`);
    field?.scrollIntoView({ block: "center" });
    field?.focus();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    update.mutate({ ...changedFields(dependentPayload(draft), dependentPayload(initial)), ...(needsConsent && healthConsent ? { healthConsent: true } : {}) });
  };

  return (
    <div className="space-y-4">
      {missing.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--public-primary-soft)] px-4 py-3 text-sm">
          <span>Còn thiếu {missing.join(", ")}.</span>
          <button type="button" onClick={fillMissing} className="min-h-11 font-semibold text-[var(--public-primary)] underline underline-offset-4">Bổ sung ngay</button>
        </div>
      ) : null}
      <form onSubmit={submit} className="space-y-4">
        <FormSection title="Cá nhân">
          <div ref={personal} className="grid gap-4 sm:grid-cols-2">
            <CheckedField label="Họ và tên" required value={draft.fullName} saved={initial.fullName} maxLength={LIMIT.name} check={personNameError} onChange={(value) => set("fullName", value)} />
            <label className="text-sm font-semibold">Mối quan hệ<select className={FIELD_CLASS} value={draft.relationship} onChange={(e) => set("relationship", e.target.value)}>{Object.entries(DEPENDENT_RELATIONSHIPS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label data-field="ngày sinh" className="text-sm font-semibold">Ngày sinh<VietnamDateInput className={FIELD_CLASS} ariaLabel="Ngày sinh" value={draft.dateOfBirth} min={MIN_BIRTH_DATE} max={getVietnamYesterdayDateInput()} onChange={(value) => set("dateOfBirth", value)} /></label>
            <label data-field="giới tính" className="text-sm font-semibold">Giới tính<select className={FIELD_CLASS} value={draft.gender} onChange={(e) => set("gender", e.target.value)}><option value="">Chưa cập nhật</option><option value="MALE">Nam</option><option value="FEMALE">Nữ</option><option value="OTHER">Khác</option></select></label>
            <CheckedField label="CCCD/Định danh" value={draft.cccd} saved={initial.cccd} inputMode="numeric" check={citizenIdError} onChange={(value) => set("cccd", cleanCitizenId(value))} />
            <label className="text-sm font-semibold">Địa chỉ<input className={FIELD_CLASS} value={draft.address} onChange={(e) => set("address", e.target.value)} maxLength={LIMIT.address} /></label>
          </div>
          <p className="mt-3 text-xs text-[var(--public-muted)]">Email và số điện thoại lấy từ tài khoản của bạn khi đặt lịch.</p>
        </FormSection>

        <InsuranceSection value={draft} onChange={patch} />
        <HealthSection value={draft} onChange={patch} needsConsent={needsConsent} consent={healthConsent} onConsent={setHealthConsent} />

        <SaveBar dirty={dirty} pending={update.isPending} />
      </form>

      <section className="rounded-xl border border-[var(--public-danger)] bg-[var(--public-surface)] p-4 sm:p-5">
        <h2 className="text-base font-bold text-[var(--public-danger)]">Ngừng quản lý hồ sơ này</h2>
        <p className="mt-1 text-sm text-[var(--public-text-soft)]">Lịch đã đặt cho {dependent.fullName} vẫn được giữ. Bạn không chọn được người này khi đặt lịch mới.</p>
        {confirmArchive ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={archive.isPending}
              onClick={() => archive.mutate(dependent.id, { onSuccess: () => router.replace("/tai-khoan/ho-so") })}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--public-danger)] px-4 text-sm font-semibold text-white disabled:opacity-70"
            >
              {archive.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              Xác nhận ngừng quản lý
            </button>
            <button type="button" onClick={() => setConfirmArchive(false)} className="public-button-secondary min-h-11 rounded-lg px-4 text-sm font-semibold">Giữ hồ sơ</button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmArchive(true)} className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-[var(--public-danger)] px-4 text-sm font-semibold text-[var(--public-danger)] hover:bg-[var(--public-danger-soft)]">
            Ngừng quản lý {dependent.fullName}
          </button>
        )}
      </section>
    </div>
  );
}

export default function PatientDependentEditPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const query = usePatientDependent(id);

  return (
    <div className="space-y-5">
      <PatientPageHeader title="Hồ sơ và người thân" description="Chọn một người để xem và sửa thông tin. Hồ sơ đầy đủ giúp điền nhanh khi đặt lịch." />
      <PersonSwitcher selected={id} />
      {query.isLoading ? (
        <PatientPageLoading />
      ) : query.isError ? (
        <PatientPageError message={query.error instanceof Error ? query.error.message : "Không tải được hồ sơ người thân."} onRetry={() => query.refetch()} />
      ) : !query.data ? (
        <PatientEmptyState
          title="Không tìm thấy hồ sơ"
          description="Hồ sơ có thể đã ngừng được quản lý hoặc không thuộc tài khoản này."
          action={<button type="button" onClick={() => router.replace("/tai-khoan/ho-so")} className="public-button-secondary min-h-11 rounded-lg px-4 text-sm font-semibold">Về trang hồ sơ</button>}
        />
      ) : (
        <DependentForm key={JSON.stringify(draftFromDependent(query.data))} dependent={query.data} />
      )}
    </div>
  );
}
