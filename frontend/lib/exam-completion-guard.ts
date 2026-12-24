import type { ConfirmFn } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import type { RecordGap } from "@/lib/types";

const gapLabel: Record<RecordGap, string> = {
  CONCLUSION: "chẩn đoán hoặc hướng điều trị",
  DRAFT_PRESCRIPTION: "phát hành đơn thuốc nháp",
};

/** Phần hồ sơ còn thiếu viết thành lời. Máy chủ xét thiếu gì, web chỉ diễn đạt (app cũng đọc cùng danh sách này). */
export const recordGapsText = (gaps: RecordGap[]) => gaps.map((gap) => gapLabel[gap]).join(", ");

/** Hỏi lại khi hồ sơ còn thiếu; đủ rồi thì cho qua. Trả về true khi nên tiếp tục hoàn thành. */
export const confirmCompleteWithGaps = async (bookingCode: string, gaps: RecordGap[], confirm: ConfirmFn) =>
  !gaps.length ||
  confirm({
    title: "Hoàn thành khám khi hồ sơ còn thiếu?",
    message: `Lịch ${bookingCode} còn thiếu: ${recordGapsText(gaps)}.`,
    confirmLabel: "Vẫn hoàn thành",
  });

/** Tra hồ sơ của lịch rồi hỏi lại nếu còn thiếu. Không chặn: lỗi tra cứu không được cản việc hoàn thành. */
export async function confirmCompleteWithRecordCheck(bookingCode: string, confirm: ConfirmFn): Promise<boolean> {
  let gaps: RecordGap[];
  try {
    const result = await apiRequest<{ items: Array<{ gaps: RecordGap[] }> }>("/dashboard/medical-records", {
      query: { q: bookingCode, limit: 1 },
    });
    gaps = result.items[0]?.gaps ?? ["CONCLUSION"];
  } catch {
    return true;
  }
  return confirmCompleteWithGaps(bookingCode, gaps, confirm);
}
