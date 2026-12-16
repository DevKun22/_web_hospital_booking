import { slugifyHeading } from "@/lib/markdown";
import type { ContentSection } from "@/lib/types";

// Neo của từng mục giới thiệu; trùng tiêu đề thì thêm số thứ tự. Mục đầu tiên khớp với liên kết nguồn mà chatbot trả về
// (backend dựng cùng kiểu neo từ tiêu đề mục).
export const sectionAnchors = (sections: ContentSection[] | undefined) => {
  const used = new Set<string>();
  return (sections ?? [])
    .filter((section) => section.title.trim() && section.body.trim())
    .map((section) => {
      const base = slugifyHeading(section.title) || "muc";
      let id = base;
      let suffix = 2;
      while (used.has(id) || used.has(`${id}-title`)) id = `${base}-${suffix++}`;
      used.add(id);
      used.add(`${id}-title`);
      return { id, title: section.title, body: section.body };
    });
};
