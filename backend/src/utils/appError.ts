export class AppError extends Error {
  statusCode: number;
  code?: string;
  // Với lỗi cần chờ (429): số giây phải chờ, đưa vào thân phản hồi để giao diện đếm ngược.
  retryAfterSeconds?: number;
  // Số lần thử còn lại trước khi bị khóa (đăng nhập sai), để giao diện báo cho người dùng.
  attemptsLeft?: number;

  constructor(
    message: string,
    statusCode = 400,
    code?: string,
    options: { retryAfterSeconds?: number; attemptsLeft?: number } = {},
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.attemptsLeft = options.attemptsLeft;
  }
}
