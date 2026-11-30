// Tỉ lệ ảnh dùng chung cho mọi trang công khai; app mobile dùng cùng bộ số này (`AppMediaRatio` trong app_design_tokens.dart).
// Đổi một nơi là đổi cả web lẫn mobile, nên sửa hai tệp cùng lúc.
//
// - wide 16:9: ảnh chuyên khoa, gói khám, bài viết, biểu ngữ (thẻ, đầu trang chi tiết, ảnh bìa).
// - person 4:3: ảnh bác sĩ (thẻ và đầu trang chi tiết), cắt lấy phần đầu và vai.
// - square 1:1: ảnh đại diện nhỏ và ô ảnh vuông ở dòng danh sách.
// Giữ nguyên chuỗi lớp ở dạng chữ để công cụ Tailwind nhận ra.
export const MEDIA_RATIO = {
  wide: "aspect-video",
  person: "aspect-[4/3]",
  square: "aspect-square",
} as const;
