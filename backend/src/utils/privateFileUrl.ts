// Tệp kết quả khám được lưu riêng tư: chỉ mở được khi đường dẫn có chữ ký, và ai cầm đường dẫn có chữ ký cũng mở được mà không cần
// đăng nhập. Vì vậy chữ ký chỉ được tạo ở máy chủ, ngay lúc tải tệp cho người đã được kiểm tra quyền, và không bao giờ gửi ra ngoài.

const SIGNATURE = /(\/authenticated\/)s--[^/]+--\//g;
const PUBLIC_ID = /\/raw\/authenticated\/(?:v\d+\/)?(.+)$/;

/** Đường dẫn dùng để nhận biết tệp; mở trực tiếp sẽ bị kho lưu trữ từ chối. */
export const withoutSignature = (value: string) => value.replace(SIGNATURE, "$1");

/** Mã tệp trong kho lưu trữ, để tìm đúng tệp dù bản ghi cũ còn lưu đường dẫn có chữ ký. */
export const privateFileIdOf = (url: string) => {
  const match = withoutSignature(url).match(PUBLIC_ID);
  return match ? decodeURIComponent(match[1]) : null;
};

/** Áp cho mọi phản hồi JSON của máy chủ, nên màn hình hay API mới thêm sau này cũng không thể làm lộ chữ ký. */
export const hideFileSignatures = (_key: string, value: unknown) =>
  typeof value === "string" && value.includes("/authenticated/s--") ? withoutSignature(value) : value;
