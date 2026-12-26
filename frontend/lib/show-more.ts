import { createSlug } from "@/lib/slug";

// Quy tắc chung của danh sách "Xem thêm"; app dùng cùng câu chữ.

/** Số mục đang hiện: ít nhất đủ để mục đang chọn không bị ẩn. */
export const visibleCount = (total: number, pageSize: number, opened: number, selectedIndex: number) =>
  Math.min(total, Math.max(opened, pageSize, Math.ceil((selectedIndex + 1) / pageSize) * pageSize));

export const shownLabel = (shown: number, total: number, noun: string) => (shown < total ? `Đang hiện ${shown} trong ${total} ${noun}` : `${total} ${noun}`);

export const showMoreLabel = (remaining: number, pageSize: number, noun: string) =>
  remaining > pageSize ? `Xem thêm ${pageSize} trong ${remaining} còn lại` : `Xem thêm ${remaining} ${noun}`;

/** Mọi từ đã gõ (bỏ dấu) đều có trong nội dung thì khớp. */
export const matchesSearch = (text: string, query: string) => {
  const haystack = createSlug(text);
  return createSlug(query).split("-").every((term) => haystack.includes(term));
};
