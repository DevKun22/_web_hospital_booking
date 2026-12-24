import { prisma } from "../../../config/prisma.js";
import { logger } from "../../../observability/logger.js";
import type { AIChatbotOutput, ChatBookingDraft, ChatbotResponseSource, SuggestedAction } from "../chatbot.types.js";
import { summarizeArticleText } from "../rag/generator.js";
import KnowledgeService from "../rag/knowledge.service.js";
import { TtlCache } from "../../../utils/ttlCache.js";
import { stripArticleImages } from "../../../utils/articleImages.js";
import { vary } from "../rules/variants.js";
import { withFocus } from "./follow-up.js";
import { appScreenOf } from "../rag/source-screen.js";

// Tóm tắt một bài viết kiến thức theo yêu cầu của người đọc (nút "Tóm tắt với Kun" ở trang bài viết).
// Đọc thẳng nội dung bài đã xuất bản trong DB (không qua truy hồi nên không lẫn bài khác); AI không dùng được hoặc kết quả không đáng tin
// (thêm số liệu ngoài bài) thì dùng bản tóm tắt dựng từ chính bài: đoạn mô tả và các mục.

type SummaryResult = { output: AIChatbotOutput; source: ChatbotResponseSource };

const HEALTH_DISCLAIMER = "Đây là thông tin tham khảo, không thay thế tư vấn của bác sĩ.";
const MAX_FALLBACK_HEADINGS = 6;
const FALLBACK_LEAD_CHARS = 320;

const cache = new TtlCache<SummaryResult>(60, 30 * 60_000);

const headingsOf = (markdown: string) =>
  [...markdown.matchAll(/^#{2,3}\s+(.+?)\s*#*\s*$/gm)].map((match) => match[1].trim()).filter(Boolean);

const plainLead = (markdown: string) => {
  const paragraph = stripArticleImages(markdown)
    .split(/\n{2,}/)
    .map((part) => part.replace(/^#{1,6}\s+.*$/gm, "").replace(/[*_`>#-]/g, "").replace(/\s+/g, " ").trim())
    .find((part) => part.length >= 40);
  return paragraph ? paragraph.slice(0, FALLBACK_LEAD_CHARS).trim() : "";
};

const MAX_POINT_CHARS = 280;
const LIST_ITEM = /^\s*([-*+]|\d+[.)])\s+/;
/** Mục nói khi nào cần đi khám, dấu hiệu nguy hiểm, gọi cấp cứu (xét cả tiêu đề lẫn nội dung mục): không được cắt bớt. */
const SAFETY = /khi nào|đi khám|đi ngay|dấu hiệu|cấp cứu|nguy hiểm|đột ngột|\b115\b/iu;

const plainLine = (line: string) => line.replace(LIST_ITEM, "").replace(/^\s*>\s*/, "").replace(/[*_`]/g, "").trim();
const clip = (text: string) => (text.length > MAX_POINT_CHARS ? `${text.slice(0, MAX_POINT_CHARS - 1).trimEnd()}…` : text);

/** Mục dạng danh sách: ghép các ý ngắn, bỏ bớt cả ý chứ không cắt giữa chừng. */
const joinItems = (items: string[], whole: boolean) => {
  const kept: string[] = [];
  for (const item of items) {
    if (!whole && kept.length && [...kept, item].join("; ").length > MAX_POINT_CHARS) break;
    kept.push(item.replace(/[.;,]+$/, ""));
  }
  return `${kept.join("; ")}${kept.length < items.length ? "; và các ý khác trong bài" : ""}.`;
};

/** Ý chính của từng mục trong bài, để bản tóm tắt không cần AI vẫn có nội dung chứ không chỉ tên mục. */
const sectionPoints = (markdown: string) =>
  stripArticleImages(markdown)
    .split(/^#{2,3}\s+/m)
    .slice(1)
    .flatMap((block) => {
      const [heading, ...body] = block.split("\n");
      const title = heading.replace(/#+\s*$/, "").trim();
      const whole = SAFETY.test(block);
      const filled = body.filter((item) => plainLine(item));
      const items = filled.filter((item) => LIST_ITEM.test(item)).map(plainLine);
      const lead = filled.filter((item) => !LIST_ITEM.test(item)).map(plainLine);
      if (!lead.length && !items.length) return [];
      if (whole) {
        // Giữ thứ tự như trong bài: câu dẫn trước hay sau danh sách đều có nghĩa.
        const parts = [lead.join(" "), items.length ? joinItems(items, true) : ""];
        return [`• ${title}: ${(LIST_ITEM.test(filled[0]) ? parts.reverse() : parts).filter(Boolean).join(" ")}`];
      }
      if (!lead.length || LIST_ITEM.test(filled[0]) || lead[0].endsWith(":")) {
        return [`• ${title}: ${[LIST_ITEM.test(filled[0]) ? "" : lead[0], joinItems(items.length ? items : lead, false)].filter(Boolean).join(" ")}`];
      }
      return [`• ${title}: ${clip(lead[0].match(/^.*?[.!?](\s|$)/)?.[0].trim() ?? lead[0])}`];
    });

/** Bản tóm tắt không cần AI: đoạn mô tả của bài (hoặc đoạn mở đầu) và các mục chính. */
export const fallbackSummary = (article: { title: string; summary: string | null; content: string }) => {
  const lead = article.summary?.trim() || plainLead(article.content);
  const headings = headingsOf(article.content).slice(0, MAX_FALLBACK_HEADINGS);
  const sections = sectionPoints(article.content).slice(0, MAX_FALLBACK_HEADINGS);
  const parts = [
    // Bài không có phần mở riêng thì đoạn mô tả chính là câu đầu của một mục: không lặp lại.
    lead && !sections.some((point) => point.includes(lead)) ? `• ${lead}` : "",
    ...(sections.length ? sections : headings.length ? [`• Bài gồm các mục: ${headings.join(", ")}.`] : []),
  ].filter(Boolean);
  return parts.length ? parts.join("\n") : `• Bài "${article.title}" chưa có đủ nội dung để tóm tắt, Quý khách mở bài để đọc nhé.`;
};

class ArticleSummaryFlow {
  async summarize(input: { slug: string; draft: ChatBookingDraft; aiEnabled: boolean; model?: string }): Promise<SummaryResult | null> {
    const article = await prisma.article.findFirst({
      where: { slug: input.slug, status: "PUBLISHED" },
      select: {
        id: true,
        slug: true,
        title: true,
        summary: true,
        content: true,
        updatedAt: true,
        reviewerName: true,
        reviewedAt: true,
        department: { select: { id: true, name: true } },
      },
    });
    if (!article) return null;

    const version = KnowledgeService.version;
    const key = `${article.id}|${article.updatedAt.getTime()}|${input.aiEnabled ? 1 : 0}|${input.model ?? ""}`;
    const hit = cache.get(key, version);
    if (hit) return { ...hit, output: { ...hit.output, draft: withFocus(input.draft, hit.output.draft.focus) } };

    let aiSummary: string | null = null;
    if (input.aiEnabled) {
      aiSummary = await summarizeArticleText({ title: article.title, content: article.content, model: input.model }).catch((error) => {
        logger.warn("[CHATBOT_RAG] Không gọi được AI để tóm tắt bài, dùng bản dựng từ bài:", error);
        return null;
      });
    }
    const summary = aiSummary ?? fallbackSummary(article);
    const intro = vary([`Kun tóm tắt bài "${article.title}" cho Quý khách nhé:`, `Đây là những ý chính của bài "${article.title}":`]);

    const actions: SuggestedAction[] = article.department
      ? [
          { type: "ASK_QUESTION", label: "Khi nào nên đi khám?", payload: { question: `Khi nào nên đến khám ${article.department.name}?` } },
          { type: "VIEW_DEPARTMENT", label: `Xem ${article.department.name}`, payload: { departmentId: article.department.id } },
          { type: "START_BOOKING", label: "Đặt lịch khám", payload: { prefill: { departmentId: article.department.id } } },
        ]
      : [
          { type: "VIEW_DEPARTMENTS", label: "Tìm chuyên khoa phù hợp", payload: {} },
          { type: "START_BOOKING", label: "Đặt lịch khám", payload: {} },
        ];

    const result: SummaryResult = {
      output: {
        reply: `${intro}\n${summary}\n${HEALTH_DISCLAIMER}`,
        intent: "GENERAL_HOSPITAL_INFO",
        state: "BOOKING_GUIDE",
        nextStep: "END",
        confidence: aiSummary ? 0.9 : 0.7,
        draft: withFocus(
          input.draft,
          article.department ? { type: "department", id: article.department.id, name: article.department.name, departmentId: article.department.id } : undefined,
        ),
        suggestedActions: actions,
        sources: [
          {
            id: article.id,
            type: "ARTICLE",
            title: article.title,
            url: `/kien-thuc/${article.slug}`,
            app: appScreenOf({ type: "ARTICLE", sourceId: article.id, url: `/kien-thuc/${article.slug}` }),
            ...(article.reviewedAt ? { reviewedBy: article.reviewerName, updatedAt: article.reviewedAt.toISOString() } : {}),
          },
        ],
      },
      source: aiSummary ? "AI" : "SYSTEM",
    };
    // Chỉ nhớ bản do AI tóm tắt; kho đổi phiên bản giữa chừng thì không nhớ.
    if (aiSummary && version === KnowledgeService.version) cache.set(key, result, version);
    return result;
  }
}

export default new ArticleSummaryFlow();
