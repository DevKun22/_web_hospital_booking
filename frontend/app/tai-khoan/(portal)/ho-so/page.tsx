"use client";

import { CheckedField } from "@/components/patient/checked-field";
import { HealthSection, InsuranceSection } from "@/components/patient/health-parts";
import { useState, type FormEvent } from "react";
import { VietnamDateInput } from "@/components/ui/vietnam-date-input";
import { useMutationToast } from "@/components/patient/patient-toast";
import { PatientPageError, PatientPageHeader, PatientPageLoading } from "@/components/patient/patient-page-ui";
import { FIELD_CLASS, FormSection, PersonSwitcher, READONLY_CLASS, SaveBar } from "@/components/patient/profile-parts";
import { usePatientAuth } from "@/lib/patient-auth";
import type { PatientUser } from "@/lib/patient-portal-types";
import { usePatientProfile, useUpdateProfile } from "@/features/portal/hooks";
import { getVietnamYesterdayDateInput } from "@/lib/date";
import { changedFields, citizenIdError, cleanCitizenId, LIMIT, MIN_BIRTH_DATE, personNameError } from "@/lib/person-fields";
import { changesHealth, HEALTH_CONSENT_VERSION } from "@/lib/person-health";

type ProfileDraft = { fullName: string; dateOfBirth: string; gender: string; cccd: string; address: string; hasBHYT: boolean; healthInsuranceCode: string; registeredHospital: string; allergies: string; medicalHistory: string; familyHistory: string };
const nullable = (value: string) => value.trim() || null;

const draftFromProfile = (profile: PatientUser): ProfileDraft => {
  const detail = profile.patientProfile;
  return {
    fullName: profile.fullName || "",
    dateOfBirth: detail?.dateOfBirth?.slice(0, 10) || "",
    gender: detail?.gender || "",
    cccd: detail?.cccd || "",
    address: detail?.address || "",
    hasBHYT: detail?.hasBHYT || false,
    healthInsuranceCode: detail?.healthInsuranceCode || "",
    registeredHospital: detail?.registeredHospital || "",
    allergies: detail?.allergies || "",
    medicalHistory: detail?.medicalHistory || "",
    familyHistory: detail?.familyHistory || "",
  };
};

const profilePayload = (draft: ProfileDraft) => ({
  fullName: draft.fullName.trim(),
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

function ProfileForm({ profile }: { profile: PatientUser }) {
  const { refreshUser } = usePatientAuth();
  const [initial] = useState(() => draftFromProfile(profile));
  const [draft, setDraft] = useState<ProfileDraft>(initial);
  const [healthConsent, setHealthConsent] = useState(false);
  const mutation = useUpdateProfile(async () => { await refreshUser(); });
  useMutationToast(mutation, { success: "Đã cập nhật hồ sơ.", fallbackError: "Không thể lưu hồ sơ." });
  const set = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const needsConsent = profile.patientProfile?.healthConsentVersion !== HEALTH_CONSENT_VERSION && changesHealth(draft, initial);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutation.mutate({
      ...changedFields(profilePayload(draft), profilePayload(initial)),
      ...(needsConsent && healthConsent ? { healthConsent: true } : {}),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormSection title="Cá nhân">
        <div className="grid gap-4 sm:grid-cols-2">
          <CheckedField label="Họ và tên" required value={draft.fullName} saved={initial.fullName} maxLength={LIMIT.name} check={personNameError} onChange={(value) => set("fullName", value)} />
          <label className="text-sm font-semibold">Ngày sinh<VietnamDateInput className={FIELD_CLASS} ariaLabel="Ngày sinh" value={draft.dateOfBirth} min={MIN_BIRTH_DATE} max={getVietnamYesterdayDateInput()} onChange={(value) => set("dateOfBirth", value)} /></label>
          <label className="text-sm font-semibold">Giới tính<select className={FIELD_CLASS} value={draft.gender} onChange={(e) => set("gender", e.target.value)}><option value="">Chưa cập nhật</option><option value="MALE">Nam</option><option value="FEMALE">Nữ</option><option value="OTHER">Khác</option></select></label>
          <CheckedField label="CCCD/Định danh" value={draft.cccd} saved={initial.cccd} inputMode="numeric" check={citizenIdError} onChange={(value) => set("cccd", cleanCitizenId(value))} />
          <label className="text-sm font-semibold">Email đăng nhập<input className={READONLY_CLASS} value={profile.email || ""} readOnly aria-readonly="true" /></label>
          <label className="text-sm font-semibold">Số điện thoại<input className={READONLY_CLASS} value={profile.phone || ""} readOnly aria-readonly="true" /></label>
          <label className="text-sm font-semibold sm:col-span-2">Địa chỉ<input className={FIELD_CLASS} value={draft.address} onChange={(e) => set("address", e.target.value)} maxLength={LIMIT.address} /></label>
        </div>
      </FormSection>

      <InsuranceSection value={draft} onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))} />
      <HealthSection value={draft} onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))} needsConsent={needsConsent} consent={healthConsent} onConsent={setHealthConsent} />

      <SaveBar dirty={dirty} pending={mutation.isPending} />
    </form>
  );
}

export default function PatientProfilePage() {
  const query = usePatientProfile();
  return (
    <div className="space-y-5">
      <PatientPageHeader title="Hồ sơ và người thân" description="Chọn một người để xem và sửa thông tin. Hồ sơ đầy đủ giúp điền nhanh khi đặt lịch." />
      <PersonSwitcher selected="self" />
      {query.isLoading ? (
        <PatientPageLoading />
      ) : query.isError || !query.data ? (
        <PatientPageError message={query.error instanceof Error ? query.error.message : "Không tải được hồ sơ."} onRetry={() => query.refetch()} />
      ) : (
        <ProfileForm key={`${query.data.profile.id}-${query.data.profile.email}-${JSON.stringify(draftFromProfile(query.data.profile))}`} profile={query.data.profile} />
      )}
    </div>
  );
}

