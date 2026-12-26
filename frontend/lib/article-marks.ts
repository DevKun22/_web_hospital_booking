// Màu chữ và tô nền dùng trong bài viết: bốn lựa chọn mỗi loại, đã chọn sẵn để luôn dễ đọc ở nền sáng và nền tối.
// Trong nội dung lưu, chữ có màu nằm giữa cặp thẻ `<c-do>…</c-do>`, chữ tô nền giữa `<n-vang>…</n-vang>`, gạch chân giữa `<u>…</u>`.
// App điện thoại (article_markdown.dart) và phần Kun đọc bài (backend articleText.ts) theo cùng quy ước.
export const TEXT_COLORS = [
  { id: "xanh", label: "Xanh dương" },
  { id: "la", label: "Xanh lá" },
  { id: "cam", label: "Cam" },
  { id: "do", label: "Đỏ" },
] as const;

export const HIGHLIGHTS = [
  { id: "vang", label: "Vàng" },
  { id: "xanh", label: "Xanh dương" },
  { id: "la", label: "Xanh lá" },
  { id: "do", label: "Đỏ nhạt" },
] as const;

export const isTextColor = (id: string) => TEXT_COLORS.some((color) => color.id === id);
export const isHighlight = (id: string) => HIGHLIGHTS.some((color) => color.id === id);
