// Quy tắc của tệp kết quả khám ở web, khớp với giới hạn của máy chủ.

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

type FileInfo = { size: number; type: string };

/** Lý do tệp không đính kèm được; rỗng là hợp lệ. Kiểm trước để không phải đợi tải lên mới biết. */
export const medicalFileProblem = (file: FileInfo) => {
  if (!ACCEPTED.includes(file.type)) return "Chỉ đính kèm được tệp PDF, JPG, PNG hoặc WEBP.";
  if (!file.size) return "Tệp không có dữ liệu.";
  return file.size > MAX_BYTES ? "Tệp quá lớn. Dung lượng tối đa là 10 MB." : "";
};

export const isImageFile = (file: Pick<FileInfo, "type">) => file.type.startsWith("image/");

export const fileSizeText = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB` : `${Math.ceil(bytes / 1024)} KB`);
