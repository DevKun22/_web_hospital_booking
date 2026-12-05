// Trang chủ dựng sẵn và làm mới định kỳ (ISR) trên máy chủ web thật được dựng với đường dẫn "/index", còn trình duyệt thấy "/".
// Phần nào vẽ khác nhau theo đường dẫn (mục đang chọn, liên kết cuộn tới mục) phải quy về cùng một giá trị, nếu không React báo
// lỗi lệch khi gắn mã (#418) và dựng lại cả trang.
export const normalizePathname = (pathname: string | null) => (!pathname || pathname === "/index" ? "/" : pathname);
