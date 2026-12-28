import { doctorsFor, packagesFor, type ServiceMode } from "@/features/booking/model";
import type { BookingFlow } from "@/features/booking/use-booking-flow";
import { ChoiceList } from "@/features/booking/components/choice-list";
import { PersonPicker } from "@/features/booking/components/person-picker";
import { Field, GroupLabel, INPUT_CLASS, StepFrame } from "@/features/booking/components/step-frame";
import { doctorDisplayName, doctorInitial } from "@/lib/doctor";
import { formatCurrency } from "@/lib/format";
import { SmartImage } from "@/components/ui/smart-image";

const MODES: { value: Exclude<ServiceMode, "">; label: string; hint: string }[] = [
  { value: "DOCTOR_ONLY", label: "Khám theo bác sĩ", hint: "Trả phí khám của bác sĩ bạn chọn" },
  { value: "PACKAGE", label: "Khám theo gói", hint: "Trả một giá cho cả gói, đã gồm khám bác sĩ" },
];

export function ServiceStep({ flow, loading }: { flow: BookingFlow; loading: boolean }) {
  const { state, dispatch, catalog } = flow;
  const { selection } = state;
  const doctors = doctorsFor(catalog, selection.departmentId);
  const packages = packagesFor(catalog, selection.departmentId);
  const change = (patch: Partial<typeof selection>) => dispatch({ type: "selection_changed", patch });
  const needsPackage = selection.serviceMode === "PACKAGE" && !selection.packageId;

  return (
    <StepFrame error={flow.state.stepError} title="Bạn muốn khám gì?" description="Chọn chuyên khoa, hình thức khám và bác sĩ tiếp nhận.">
      <PersonPicker flow={flow} />

      <Field label="Chuyên khoa" required>
        <select
          value={selection.departmentId}
          onChange={(event) => {
            change({ departmentId: event.target.value, doctorId: "", packageId: "", serviceMode: "" });
            dispatch({ type: "draft_changed", patch: { timeSlotId: "" } });
          }}
          className={INPUT_CLASS}
          disabled={loading}
        >
          <option value="">Chọn chuyên khoa</option>
          {catalog.departments.map((item) => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </select>
      </Field>

      {selection.departmentId ? (
        <fieldset className="min-w-0">
          <GroupLabel>Hình thức khám</GroupLabel>
          <div className="mt-1.5 grid grid-cols-2 gap-2" role="group">
            {MODES.map(({ value, label, hint }) => {
              const active = selection.serviceMode === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => change({ serviceMode: value, packageId: "" })}
                  className={`flex flex-col rounded-lg border-2 px-3 py-2.5 text-left transition-colors ${
                    active ? "border-[var(--public-primary)] bg-[var(--public-primary-soft)]" : "border-[var(--public-border)] hover:bg-[var(--public-surface-muted)]"
                  }`}
                >
                  <span className="block text-sm font-semibold text-[var(--public-ink)]">{label}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-[var(--public-text-soft)]">{hint}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      {selection.serviceMode === "PACKAGE" ? (
        <fieldset className="min-w-0">
          <GroupLabel>Gói khám</GroupLabel>
          <ChoiceList
            key={selection.departmentId}
            label="Gói khám"
            noun="gói khám"
            items={packages}
            selectedId={selection.packageId}
            searchText={(item) => `${item.name} ${item.summary ?? ""}`}
            emptyText="Chuyên khoa này chưa có gói khám."
          >
            {(item) => (
                <label key={item.id} className="choice-row">
                  <input type="radio" name="package" checked={selection.packageId === item.id} onChange={() => change({ packageId: item.id })} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-5 text-[var(--public-ink)]">{item.name}</span>
                    {item.summary ? <span className="mt-0.5 line-clamp-2 block text-xs leading-5 text-[var(--public-muted)]">{item.summary}</span> : null}
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--public-primary-dark)]">{formatCurrency(item.finalPrice)}</span>
                  <span className="choice-row__mark" aria-hidden="true" />
                </label>
            )}
          </ChoiceList>
        </fieldset>
      ) : null}

      {selection.serviceMode && !needsPackage ? (
        <fieldset className="min-w-0">
          <GroupLabel>{selection.serviceMode === "PACKAGE" ? "Bác sĩ khám trong gói" : "Bác sĩ"}</GroupLabel>
          {selection.serviceMode === "PACKAGE" ? <p className="mt-0.5 text-xs leading-5 text-[var(--public-muted)]">Chọn bác sĩ nào giá gói cũng không đổi.</p> : null}
          <ChoiceList
            key={selection.departmentId}
            label="Bác sĩ"
            noun="bác sĩ"
            items={doctors}
            selectedId={selection.doctorId}
            searchText={(item) => `${doctorDisplayName(item)} ${item.specialization ?? ""}`}
            emptyText="Chuyên khoa này chưa có bác sĩ nhận lịch."
          >
            {(item) => (
                <label key={item.id} className="choice-row">
                  <input
                    type="radio"
                    name="doctor"
                    checked={selection.doctorId === item.id}
                    onChange={() => {
                      change({ doctorId: item.id });
                      dispatch({ type: "draft_changed", patch: { timeSlotId: "" } });
                    }}
                  />
                  {item.user.avatar ? (
                    <SmartImage src={item.user.avatar} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--public-surface-muted)] text-sm font-bold text-[var(--public-primary-dark)]" aria-hidden="true">
                      {doctorInitial(item.user.fullName)}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-5 text-[var(--public-ink)]">{doctorDisplayName(item)}</span>
                    <span className="mt-0.5 block truncate text-xs leading-5 text-[var(--public-muted)]">
                      {[item.specialization, item.experience ? `${item.experience} năm kinh nghiệm` : ""].filter(Boolean).join(" · ") || item.department.name}
                    </span>
                  </span>
                  {selection.serviceMode === "DOCTOR_ONLY" ? (
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--public-primary-dark)]">{formatCurrency(item.consultationFee)}</span>
                  ) : (
                    <span className="shrink-0 rounded-lg bg-[var(--public-success-soft)] px-2 py-0.5 text-xs font-medium text-[var(--public-success)]">Đã gồm<span className="hidden sm:inline"> trong gói</span></span>
                  )}
                  <span className="choice-row__mark" aria-hidden="true" />
                </label>
            )}
          </ChoiceList>
        </fieldset>
      ) : null}
    </StepFrame>
  );
}
