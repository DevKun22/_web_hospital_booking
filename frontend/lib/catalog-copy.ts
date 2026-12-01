// Tiêu đề và mô tả đầu các trang danh mục công khai. Một nơi duy nhất cho phần dựng sẵn trên máy chủ (khung chờ Suspense, để công cụ tìm
// kiếm và trình đọc màn hình thấy h1 ngay trong HTML đầu tiên) và cho phần chạy trên trình duyệt, nên hai bên không bao giờ lệch nhau.
export const CATALOG_COPY = {
  doctors: {
    current: "Bác sĩ",
    title: "Đội ngũ bác sĩ",
    description: "Tìm bác sĩ theo tên, chuyên khoa, kinh nghiệm. Chọn bác sĩ rồi đặt lịch theo giờ còn trống.",
  },
  departments: {
    current: "Chuyên khoa",
    title: "Chuyên khoa",
    description: "Chọn chuyên khoa theo nhu cầu khám, hoặc mô tả triệu chứng để được gợi ý.",
  },
  packages: {
    current: "Gói khám",
    title: "Gói khám",
    description: "Xem hạng mục, chuyên khoa và mức phí từng gói, rồi đặt lịch theo gói bạn chọn.",
  },
} as const;
