import { AppError } from "./appError.js";

// Giao dịch mức Serializable có thể bị cơ sở dữ liệu hủy khi xung đột ghi hoặc bế tắc (Prisma P2034); cách xử lý đúng là thử lại.
// Hai giao dịch xung đột mà thử lại cùng một lúc sẽ lại va nhau, nên mỗi lần thử lại chờ một khoảng ngẫu nhiên tăng dần để lệch nhau.
// Hết số lần thử mà vẫn xung đột thì trả lỗi 409 để giao diện mời người dùng thử lại.

const DEFAULT_ATTEMPTS = 6;
const BASE_DELAY_MS = 15;

export const isTransactionConflict = (error: unknown) => {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "P2034") return true;

  const cause = "cause" in error ? error.cause : undefined;
  if (typeof cause !== "object" || cause === null || !("kind" in cause)) return false;
  return cause.kind === "TransactionWriteConflict" ||
    (cause.kind === "postgres" && "code" in cause && cause.code === "40P01");
};

type RetryOptions = {
  attempts?: number;
  /** Chờ trước lần thử kế tiếp (ms); mặc định ngẫu nhiên, tăng dần theo số lần đã thử. Tách ra để kiểm thử không phải chờ. */
  delayMs?: (attempt: number) => number;
  sleep?: (ms: number) => Promise<void>;
};

const defaultDelay = (attempt: number) => Math.random() * Math.min(480, BASE_DELAY_MS * 2 ** attempt);

export const runWithConflictRetry = async <T>(run: () => Promise<T>, options: RetryOptions = {}): Promise<T> => {
  const attempts = options.attempts ?? DEFAULT_ATTEMPTS;
  if (!Number.isSafeInteger(attempts) || attempts < 1) {
    throw new RangeError("Số lần thử giao dịch phải là số nguyên dương.");
  }
  const delayMs = options.delayMs ?? defaultDelay;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (!isTransactionConflict(error)) throw error;
      if (attempt === attempts) {
        throw new AppError("Có thay đổi khác đang được xử lý cùng lúc. Vui lòng thử lại sau giây lát.", 409, "TRANSACTION_CONFLICT");
      }
      await sleep(delayMs(attempt));
    }
  }

};
