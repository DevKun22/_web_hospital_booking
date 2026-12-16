import { slugifyHeading } from "@/lib/markdown";
import type { ContentSection } from "@/lib/types";

// Neo của từng mục giới thiệu; trùng tiêu đề thì thêm số thứ tự. Mục đầu tiên khớp với liên kết nguồn mà chatbot trả về
// (backend dựng cùng kiểu neo từ tiêu đề mục).
export const sectionAnchors = (sections: ContentSection[] | undefined) => {
  const content = (sections ?? []).filter(section => section.title.trim() && section.body.trim());
  const bases = new Set(content.map(section => slugifyHeading(section.title) || "muc"));
  const used = new Set<string>();
  return content
    .map((section) => {
      const base = slugifyHeading(section.title) || "muc";
      let id = base;
      let suffix = 2;
      if (used.has(id)) {
        do { id = `${base}-${suffix++}`; } while (used.has(id) || bases.has(id));
      }
      used.add(id);
      return { id, title: section.title, body: section.body };
    });
};
