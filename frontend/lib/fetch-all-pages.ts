type Page<T> = { data: T[]; meta?: { hasNextPage?: boolean } };

// Máy chủ giới hạn 50 mục mỗi trang. Các màn lọc và cộng tiền ngay trên trình duyệt nên phải có đủ mọi trang,
// nếu chỉ lấy trang đầu thì mục cũ biến mất và tổng tiền chờ thanh toán bị thiếu mà không có dấu hiệu gì.
export const MAX_PAGES = 40;

export async function fetchAllPages<T>(load: (page: number) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await load(page);
    items.push(...(result.data ?? []));
    if (!result.meta?.hasNextPage) return items;
  }
  throw new Error("Danh sách quá dài để tải một lần. Vui lòng liên hệ cơ sở khám.");
}
