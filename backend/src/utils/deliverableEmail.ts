// Địa chỉ không thể nhận thư: tên miền dành riêng cho thử nghiệm và tài liệu (RFC 2606, 6761). Gồm cả dữ liệu thử tải
// (@load.devkuncare.test) và tài khoản đã xóa (@deleted.invalid): gửi tới đó chỉ tốn hạn mức và làm hỏng uy tín tên miền gửi.
const UNDELIVERABLE = /(\.(test|invalid|example|localhost)|@example\.(com|net|org)|@localhost)$/i;

export const isDeliverableEmail = (value?: string | null): value is string => {
  const email = value?.trim() ?? "";
  return /^[^\s@]+@[^\s@]+$/.test(email) && !UNDELIVERABLE.test(email);
};
