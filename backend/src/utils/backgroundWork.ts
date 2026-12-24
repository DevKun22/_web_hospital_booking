import { logger } from "../observability/logger.js";

// Việc phụ sau khi dữ liệu chính đã lưu xong (cảnh báo kho, rà lại hóa đơn): chạy tiếp mà không bắt người bấm phải đợi.
// Chỉ dùng cho việc mà kết quả trả về không phụ thuộc, và lỡ mất thì được làm lại (hàng đợi sự kiện, cảnh báo theo ngày).
const running = new Set<Promise<void>>();

export const runInBackground = (name: string, work: () => Promise<unknown>) => {
  const task = work()
    .then(() => undefined)
    .catch((error) => logger.error(`[BACKGROUND] ${name} failed:`, error))
    .finally(() => running.delete(task));
  running.add(task);
};

/** Chờ việc nền xong: dùng khi tắt máy chủ, và trong test. */
export const settleBackgroundWork = async () => {
  while (running.size) await Promise.all(running);
};
