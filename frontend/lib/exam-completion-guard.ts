import type { ConfirmFn } from "@/components/ds";
import { ApiError, apiRequest } from "@/lib/api";
import type { Appointment, RecordGap } from "@/lib/types";

const gapLabel: Record<RecordGap, string> = {
  CONCLUSION: "chẩn đoán hoặc hướng điều trị",
  DRAFT_PRESCRIPTION: "phát hành đơn thuốc nháp",
};

/** Phần hồ sơ còn thiếu viết thành lời. Máy chủ xét thiếu gì, web chỉ diễn đạt (app cũng đọc cùng danh sách này). */
export const recordGapsText = (gaps: RecordGap[]) => gaps.map((gap) => gapLabel[gap]).join(", ");

/** Phần còn thiếu của lịch; tra cứu lỗi thì coi như không thiếu, vì lời nhắc không được cản việc hoàn tất. */
const gapsOfVisit = async (bookingCode: string): Promise<RecordGap[]> => {
  try {
    const result = await apiRequest<{ items: Array<{ gaps: RecordGap[] }> }>("/dashboard/medical-records", {
      query: { q: bookingCode, limit: 1 },
    });
    return result.items[0]?.gaps ?? ["CONCLUSION"];
  } catch {
    return [];
  }
};

/**
 * Hoàn tất khám, dùng chung cho trang chủ, danh sách lịch và hồ sơ khám. Hồ sơ còn thiếu thì hỏi lại. Máy chủ tự phát hành
 * đơn nháp đã có thuốc; kho không đủ thì hỏi thêm một lần. Trả về null khi bác sĩ chọn dừng.
 */
export async function completeExam(visit: { id: string; bookingCode: string }, confirm: ConfirmFn, knownGaps?: RecordGap[]): Promise<Appointment | null> {
  const gaps = knownGaps ?? (await gapsOfVisit(visit.bookingCode));
  if (gaps.length) {
    const message = [
      gaps.includes("CONCLUSION") ? `Còn thiếu: ${gapLabel.CONCLUSION}.` : "",
      gaps.includes("DRAFT_PRESCRIPTION") ? "Đơn thuốc nháp đã có thuốc sẽ được phát hành cho dược sĩ." : "",
    ].filter(Boolean);
    const agreed = await confirm({ title: `Hoàn tất khám lịch ${visit.bookingCode}?`, message: message.join("\n"), confirmLabel: gaps.includes("CONCLUSION") ? "Vẫn hoàn tất" : "Hoàn tất" });
    if (!agreed) return null;
  }
  const send = (acknowledgeShortage: boolean) =>
    apiRequest<Appointment>(`/dashboard/appointments/${visit.id}/complete`, { method: "PATCH", body: acknowledgeShortage ? { acknowledgeShortage } : undefined });
  try {
    return await send(false);
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "STOCK_SHORT_ACK_REQUIRED") throw error;
    const agreed = await confirm({ title: "Kho không đủ thuốc", message: error.message, confirmLabel: "Vẫn hoàn tất" });
    return agreed ? send(true) : null;
  }
}
