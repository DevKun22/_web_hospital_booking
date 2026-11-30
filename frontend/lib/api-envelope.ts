// Phong bì phản hồi chung của máy chủ: một định nghĩa cho mọi lớp gọi API (trình duyệt, route handler của Next, máy chủ dựng trang, sơ đồ trang).
export type ApiEnvelope<T> = {
  success?: boolean;
  message?: string;
  data?: T;
  meta?: { total?: number };
  // Mã lỗi nghiệp vụ của máy chủ (ví dụ EMAIL_UNAVAILABLE, RATE_LIMITED) và, với 429, số giây nên chờ trước khi thử lại.
  code?: string;
  retryAfterSeconds?: number;
  // Số lần thử còn lại trước khi bị khóa tạm (đăng nhập sai).
  attemptsLeft?: number;
};
