// Địa chỉ trang bác sĩ cũ: trước đây tên được gắn thêm số thứ tự ("tran-hong-vy-24") và có một địa chỉ lấy từ tên chưa gọn.
// Nay địa chỉ chỉ là tên không dấu ("tran-hong-vy"). Địa chỉ cũ đã được chia sẻ vẫn phải mở được nên trang tự chuyển hướng vĩnh viễn sang địa chỉ mới.
const RENAMED: Record<string, string> = { "gvhd-phan-thi-the-role-bs": "phan-thi-the" };

/** Địa chỉ mới có thể thay cho một địa chỉ bác sĩ cũ, hoặc null nếu địa chỉ này không có dạng cũ. */
export function legacyDoctorSlug(slug: string): string | null {
  const renamed = RENAMED[slug];
  if (renamed) return renamed;
  const stripped = slug.replace(/-\d{1,3}$/, "");
  return stripped && stripped !== slug ? stripped : null;
}
