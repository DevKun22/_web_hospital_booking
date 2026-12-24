import { SCREEN_KEYS, subjectOf } from "../language/lexicon.js";
import type { KnowledgeSourceType } from "./rag.types.js";

/** Màn chi tiết trong app nhận mã (chuyên khoa, bác sĩ) hoặc tên rút gọn trên đường dẫn (gói khám, bài viết). */
const BY_ID = new Set<KnowledgeSourceType>(["DEPARTMENT", "DOCTOR"]);

/**
 * Màn trong app ứng với trang web của một nguồn, suy từ bảng màn hình trong từ điển nên thêm màn mới không phải sửa ở đây.
 * undefined khi app chưa có màn riêng (hỏi đáp, hướng dẫn, điều khoản): app mở trang web.
 */
export const appScreenOf = (source: { type: KnowledgeSourceType; sourceId: string; url: string | null }): string | undefined => {
  const [, base, slug] = (source.url ?? "").split("#")[0].split("/");
  if (!base) return undefined;
  const key = SCREEN_KEYS.find((item) => subjectOf(item).screen?.web === `/${base}` && !subjectOf(item).signIn);
  const screen = key && subjectOf(key).screen?.app;
  if (!screen || !slug) return screen;
  return `${screen}/${encodeURIComponent(BY_ID.has(source.type) ? source.sourceId.split("#")[0] : slug)}`;
};
