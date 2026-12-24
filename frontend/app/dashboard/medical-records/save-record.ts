import type { ConfirmFn } from "@/components/ds";
import { ApiError, apiRequest } from "@/lib/api";
import type { MedicalRecord } from "@/lib/types";
import { type RecordForm, buildRecordPayload, buildRecordUpdate, fieldLabel, toRecordForm } from "./record-model";

/**
 * Lưu các ô đã sửa. Ô nào vừa bị nơi khác đổi (app, máy khác) thì máy chủ từ chối; lúc đó cho bác sĩ xem nội dung mới và hỏi
 * trước khi thay, không tự ghi đè.
 */
export async function saveRecordChanges(record: MedicalRecord, form: RecordForm, editStart: Partial<RecordForm>, confirm: ConfirmFn) {
  const url = `/dashboard/medical-records/${record.id}`;
  const { changes, previous } = buildRecordUpdate(form, toRecordForm(record), editStart);
  const send = (seen: typeof previous) => apiRequest<MedicalRecord>(url, { method: "PATCH", body: { ...changes, previous: seen } });
  try {
    return await send(previous);
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "RECORD_FIELD_CHANGED") throw error;
    const latest = buildRecordPayload(toRecordForm(await apiRequest<MedicalRecord>(url)));
    const keys = Object.keys(changes) as (keyof RecordForm)[];
    const changedElsewhere = keys.filter((key) => latest[key] !== previous[key] && latest[key] !== changes[key]);
    const agreed = await confirm({
      title: "Hồ sơ vừa được sửa ở nơi khác",
      message: [...changedElsewhere.map((key) => `${fieldLabel[key]} đang lưu: ${latest[key] ?? "(trống)"}`), "Lưu sẽ thay bằng nội dung bạn đang ghi."].join("\n"),
      confirmLabel: "Lưu nội dung của tôi",
      tone: "danger",
    });
    if (!agreed) throw error;
    return send(Object.fromEntries(keys.map((key) => [key, latest[key]])));
  }
}
