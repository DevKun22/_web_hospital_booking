// Địa chỉ trang bác sĩ cũ: trước đây tên được gắn thêm số thứ tự ("tran-hong-vy-24") và có một địa chỉ lấy từ tên chưa gọn.
// Nay địa chỉ chỉ là tên không dấu ("tran-hong-vy"). Địa chỉ cũ đã được chia sẻ vẫn phải mở được nên trang tự chuyển hướng vĩnh viễn sang địa chỉ mới.
/** Các địa chỉ cũ đã từng có trên trang thật (tên kèm số thứ tự), dùng để chuyển hướng 308 ngay ở lớp biên, không cần gọi API. */
export const LEGACY_DOCTOR_SLUGS: readonly string[] = [
  "bui-thu-lan-20",
  "bui-van-hung-21",
  "dang-kim-trang-2",
  "dang-thanh-tuan-11",
  "dang-thu-ha-1",
  "do-van-khoi-12",
  "do-xuan-trung-30",
  "duong-anh-thinh-28",
  "duong-hong-vy-25",
  "ho-duc-khoi-23",
  "ho-kim-lan-7",
  "ho-thuy-ngoc-4",
  "hoang-cong-dung-19",
  "hoang-minh-thinh-10",
  "hoang-ngoc-phuong-9",
  "huynh-thi-chi-18",
  "huynh-xuan-hung-3",
  "ly-cong-hieu-8",
  "ly-gia-tuan-29",
  "ly-phuong-quyen-17",
  "nguyen-bich-quyen-26",
  "pham-bich-lan-15",
  "phan-huu-khang-22",
  "phan-minh-thinh-5",
  "phan-ngoc-yen-13",
  "tran-hong-vy-24",
  "tran-minh-hung-14",
  "vo-huu-dat-27",
  "vo-huu-trung-6",
  "vu-mai-ngoc-16",
  "gvhd-phan-thi-the-role-bs",
];

const RENAMED: Record<string, string> = { "gvhd-phan-thi-the-role-bs": "phan-thi-the" };

/** Địa chỉ mới có thể thay cho một địa chỉ bác sĩ cũ, hoặc null nếu địa chỉ này không có dạng cũ. */
export function legacyDoctorSlug(slug: string): string | null {
  const renamed = RENAMED[slug];
  if (renamed) return renamed;
  const stripped = slug.replace(/-\d{1,3}$/, "");
  return stripped && stripped !== slug ? stripped : null;
}
