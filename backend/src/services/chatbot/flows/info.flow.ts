import type { AIChatbotOutput, ChatBookingDraft, ChatbotResponseSource } from "../chatbot.types.js";
import KnowledgeService from "../rag/knowledge.service.js";
import { answerFromSources, extractiveAnswer, numbersAreGrounded, staysWithinSources, ungroundedTotal, type CatalogSubject, type GroundedAnswer } from "../rag/generator.js";
import { logger } from "../../../observability/logger.js";
import { foldVietnamese } from "../rules/text-normalizer.js";
import { TtlCache } from "../../../utils/ttlCache.js";
import FollowUp, { withFocus } from "./follow-up.js";
import { vary } from "../rules/variants.js";
import { decide, understand } from "../language/understand.js";
import type { ChatbotSource, RetrievedChunk } from "../rag/rag.types.js";
import { buildFactCards } from "./fact-cards.js";
import { loadSourceMeta, sourceMetaKey } from "../rag/source-meta.js";
import { asksSchedule } from "../rag/excerpt.js";
import { confidenceOf, tokenize } from "../rag/retriever.js";
import { appScreenOf } from "../rag/source-screen.js";

// Hỏi thông tin (giá, giờ làm việc, chính sách, bác sĩ, quy trình): truy hồi trong kho tri thức rồi để AI trả lời có căn cứ.
// AI không dùng được thì chọn dòng đúng điều được hỏi trong đoạn khớp nhất (rag/excerpt.ts); không có đoạn đủ liên quan thì nói thẳng là chưa có thông tin.

/** Điểm truy hồi của từng đoạn, ghi vào vết để soi vì sao câu trả lời dựa vào đoạn đó. */
export type RetrievalTrace = { id: string; type: string; score: number; coverage: number; similarity: number | null };

/** Có đoạn tri thức gần nghĩa nhưng không có câu trả lời kiểm chứng được: giữ vết truy hồi và vài câu hỏi gần nhất để người dùng bấm tiếp. */
export type InfoNoAnswer = {
  noAnswer: true;
  retrieval: RetrievalTrace[];
  nearby: AIChatbotOutput["suggestedActions"];
  ai: { called: boolean; ok: boolean; ms: number } | null;
  numericRejected: boolean;
  /** AI tự đếm bác sĩ, gói khám, khoa trên vài đoạn tìm được: bỏ câu đó, để flows/count.flow.ts đếm từ danh mục. */
  countSubject: CatalogSubject | null;
};

type InfoResult = {
  output: AIChatbotOutput;
  source: ChatbotResponseSource;
  sourceIds: string[];
  retrieval: RetrievalTrace[];
  /** Có gọi AI sinh câu trả lời và AI có trả lời được không. */
  ai: { called: boolean; ok: boolean; ms: number } | null;
  /** Câu trả lời AI bị bỏ vì có con số không có trong nguồn. */
  numericRejected?: boolean;
};

const toRetrievalTrace = (chunks: RetrievedChunk[]): RetrievalTrace[] =>
  chunks.map((item) => ({
    id: item.chunk.id,
    type: item.chunk.sourceType,
    score: Number(item.score.toFixed(5)),
    coverage: Number(item.coverage.toFixed(3)),
    similarity: item.similarity === null ? null : Number(item.similarity.toFixed(3)),
  }));

const RETRIEVED_LIMIT = 5;

const NEARBY_MAX = 2;
const NEARBY_MIN_COVERAGE = 0.34;
const NEARBY_MIN_SIMILARITY = 0.55;
const NEARBY_LABEL_MAX = 44;

/**
 * Chưa trả lời được thì gợi ý các câu hỏi thường gặp gần nghĩa nhất (tiêu đề đoạn FAQ chính là câu hỏi), để người dùng bấm hỏi tiếp
 * thay vì tự đoán cách diễn đạt khác. Chỉ lấy đoạn đủ gần để không gợi ý lạc đề.
 */
export const nearbyQuestionActions = (chunks: RetrievedChunk[]): AIChatbotOutput["suggestedActions"] =>
  chunks
    .filter((item) => item.chunk.sourceType === "FAQ" && (item.coverage >= NEARBY_MIN_COVERAGE || (item.similarity ?? 0) >= NEARBY_MIN_SIMILARITY))
    .slice(0, NEARBY_MAX)
    .map((item) => {
      const title = item.chunk.title.trim();
      const label = title.length > NEARBY_LABEL_MAX ? `${title.slice(0, NEARBY_LABEL_MAX - 1).trimEnd()}…` : title;
      return { type: "ASK_QUESTION" as const, label, payload: { question: title } };
    });

// Câu hỏi thông tin lặp lại (giờ làm việc, giá, chính sách) được trả từ bộ nhớ đệm, khỏi gọi AI; hết hiệu lực khi kho tri thức đồng bộ lại.
const answerCache = new TtlCache<InfoResult>(100, 10 * 60_000);
const cacheKey = (message: string, aiEnabled: boolean, model?: string) => `${aiEnabled ? 1 : 0}|${model ?? ""}|${foldVietnamese(message)}`;

/** Không có thông tin: dẫn người dùng sang việc Kun làm được thay vì dừng ở lời xin lỗi. */
const knowledgeActions = (): AIChatbotOutput["suggestedActions"] => [
  { type: "VIEW_DEPARTMENTS", label: "Xem chuyên khoa", payload: {} },
  { type: "VIEW_PACKAGES", label: "Xem gói khám", payload: {} },
  { type: "CONTACT_STAFF", label: "Hỏi nhân viên hỗ trợ", payload: {} },
];

/** Nhiều đoạn của cùng một bài viết chỉ hiện một nguồn (đoạn đầu tiên được dùng, trỏ đúng mục đó); nguồn là nội dung được duyệt kèm người duyệt và ngày cập nhật. */
export const toSources = async (chunks: RetrievedChunk[], ids: string[]): Promise<ChatbotSource[]> => {
  const seen = new Set<string>();
  const picked = ids
    .map((id) => chunks.find((item) => item.chunk.id === id))
    .filter((item): item is RetrievedChunk => Boolean(item))
    .filter((item) => {
      const key = sourceMetaKey({ type: item.chunk.sourceType, sourceId: item.chunk.sourceId });
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  // Không tra được thông tin duyệt thì vẫn trả nguồn như cũ: đây chỉ là phần bổ sung, không được làm hỏng câu trả lời.
  const meta = await loadSourceMeta(picked.map((item) => ({ type: item.chunk.sourceType, sourceId: item.chunk.sourceId }))).catch(() => new Map());
  return picked.map((item) => {
    const info = meta.get(sourceMetaKey({ type: item.chunk.sourceType, sourceId: item.chunk.sourceId }));
    return {
      id: item.chunk.id,
      type: item.chunk.sourceType,
      title: item.chunk.title,
      url: item.chunk.url,
      app: appScreenOf({ type: item.chunk.sourceType, sourceId: item.chunk.sourceId, url: item.chunk.url }),
      ...(info ? { reviewedBy: info.reviewedBy, updatedAt: info.updatedAt } : {}),
    };
  });
};

/**
 * Câu hỏi nối tiếp rất ngắn ("Dấu hiệu gì?", "Còn trẻ em thì sao?") không tự mang chủ đề. Khi câu trước cũng là câu hỏi thông tin,
 * ghép câu trước vào để truy hồi và AI hiểu đang nói về gì; câu dài đủ ý hoặc đang giữa luồng đặt lịch thì giữ nguyên.
 */
const FOLLOW_UP_MAX_WORDS = 5;
const TALK_OPERATIONS = new Set<string>(["GREETING", "ASK_CAPABILITIES", "RESET_FLOW", "OPEN_SCREEN"]);
export const withConversationTopic = (message: string, previous: { message: string | null; intent: string | null }) => {
  if (!previous.message || previous.intent !== "GENERAL_HOSPITAL_INFO") return message;
  // Nhắc tên một mục mới là đổi chủ đề; câu trước chỉ là chào hỏi thì không có chủ đề để ghép.
  if (understand(message).subjects.length || TALK_OPERATIONS.has(decide(understand(previous.message))?.operation ?? "")) return message;
  const words = message.trim().split(/\s+/).filter(Boolean);
  if (words.length > FOLLOW_UP_MAX_WORDS) return message;
  return `${previous.message.trim().replace(/[?!.\s]+$/g, "")}. ${message.trim()}`;
};

const REWRITE_MAX_CHARS = 300;
/** AI được thêm vài chữ nối cho câu trọn ý, không được thêm một điều chưa ai nói. */
const REWRITE_MAX_NEW_WORDS = 2;

/**
 * Câu nối tiếp dài hơn ("đi khám ở đó cần chuẩn bị gì trước không") do AI viết lại cho đủ ý trong chính lượt phân tích ý định.
 * Chỉ dùng để tra kho, và chỉ khi mọi chữ đều lấy từ câu này, các câu trước hoặc chủ đề đang nói; không thì giữ câu gốc.
 */
export const acceptedRewrite = (rewrite: string | null | undefined, message: string, context: string[]): string | null => {
  const text = rewrite?.trim();
  if (!text || !context.length || text.length > REWRITE_MAX_CHARS) return null;
  const known = new Set(tokenize([message, ...context].join(" ")).words);
  const own = new Set(tokenize(message).words);
  const words = [...new Set(tokenize(text).words)];
  const added = words.filter((word) => !known.has(word));
  if (added.length > REWRITE_MAX_NEW_WORDS || added.some((word) => /\d/.test(word))) return null;
  // Phải còn giữ điều vừa hỏi: đánh rơi quá nửa số chữ là AI đã đổi sang câu khác.
  if ([...own].filter((word) => words.includes(word)).length * 2 < own.size) return null;
  return words.some((word) => !own.has(word)) ? text : null;
};

/** Nội dung sức khỏe luôn kèm lời nhắc, do mã thêm vào chứ không nhờ AI nhớ. */
const HEALTH_DISCLAIMER = "Đây là thông tin tham khảo, không thay thế tư vấn của bác sĩ.";

/** Hỏi về lịch mà câu trả lời lấy từ kho tri thức (không biết giờ trống): chỉ tới nút xem ngày, không để câu hỏi rơi mất. */
const SCHEDULE_HINT = "Quý khách bấm nút bên dưới để xem ngày còn trống nhé.";

/** Hỏi lại đúng câu vừa hỏi mà vẫn chưa có thông tin: nói thẳng và đưa người dùng tới nhân viên, không lặp y nguyên. */
export const noInformationRepeatOutput = (draft: ChatBookingDraft): AIChatbotOutput => ({
  reply: "Kun vẫn chưa tìm thấy thông tin cho câu này. Quý khách thử hỏi cách khác, hoặc hỏi nhân viên hỗ trợ để được trả lời trực tiếp nhé.",
  intent: "GENERAL_HOSPITAL_INFO",
  state: "BOOKING_GUIDE",
  nextStep: "SHOW_BOOKING_GUIDE",
  confidence: 0.3,
  draft,
  suggestedActions: [
    { type: "CONTACT_STAFF", label: "Hỏi nhân viên hỗ trợ", payload: {} },
    { type: "VIEW_DEPARTMENTS", label: "Xem chuyên khoa", payload: {} },
  ],
});

const NO_INFORMATION_REPLIES = [
  "Kun chưa tìm thấy thông tin phù hợp về câu này. Kun trả lời tốt nhất về chuyên khoa, bác sĩ, gói khám, giá, giờ làm việc và chính sách đặt lịch, hoặc Quý khách nhờ nhân viên hỗ trợ nhé.",
  "Câu này nằm ngoài phần thông tin Kun có. Quý khách thử hỏi về chuyên khoa, bác sĩ, gói khám, giá hay cách đặt lịch, hoặc hỏi nhân viên hỗ trợ nhé.",
];

// Có câu hỏi thường gặp gần nghĩa: nói thẳng là chưa có đúng câu trả lời và chỉ ra câu gần nhất để bấm.
const NO_INFORMATION_WITH_NEARBY = [
  "Kun chưa có thông tin đúng với câu này. Có thể Quý khách muốn hỏi một trong các câu bên dưới, hoặc Quý khách hỏi nhân viên hỗ trợ nhé.",
  "Kun chưa tìm thấy câu trả lời chính xác cho điều Quý khách hỏi. Quý khách xem thử các câu gần nghĩa bên dưới, hoặc nhờ nhân viên hỗ trợ giúp Quý khách nhé.",
];

export const noInformationOutput = (draft: ChatBookingDraft, nearby: AIChatbotOutput["suggestedActions"] = []): AIChatbotOutput => ({
  reply: vary(nearby.length ? NO_INFORMATION_WITH_NEARBY : NO_INFORMATION_REPLIES),
  intent: "GENERAL_HOSPITAL_INFO",
  state: "BOOKING_GUIDE",
  nextStep: "SHOW_BOOKING_GUIDE",
  confidence: 0.3,
  draft,
  suggestedActions: [...nearby, ...knowledgeActions()].slice(0, 4),
});

/** Câu trả lời cuối là "chưa có thông tin" (đường lùi hoặc hệ thống không có căn cứ): dùng để đo tỉ lệ kho tri thức chưa đáp ứng được. */
export const isNoInformationOutput = (output: AIChatbotOutput, source: ChatbotResponseSource) =>
  source === "FALLBACK" ||
  (source === "SYSTEM" && output.intent === "GENERAL_HOSPITAL_INFO" && output.confidence <= 0.3 && !output.sources?.length);

class InfoFlow {
  /** Câu trả lời đã có trong bộ nhớ đệm cho đúng câu hỏi này, nếu có. */
  cached(input: { message: string; draft: ChatBookingDraft; aiEnabled: boolean; model?: string }): InfoResult | null {
    const hit = answerCache.get(cacheKey(input.message, input.aiEnabled, input.model), KnowledgeService.version);
    // Câu trả lời nhớ kèm chủ đề (bác sĩ, khoa, gói) để câu hỏi kế tiếp hiểu "bác sĩ này".
    return hit ? { ...hit, output: { ...hit.output, draft: withFocus(input.draft, hit.output.draft.focus) } } : null;
  }

  /** Truy hồi các đoạn tri thức cho câu hỏi. */
  retrieve(message: string) {
    return KnowledgeService.retrieve(message, { limit: RETRIEVED_LIMIT });
  }

  /**
   * Trả lời một câu hỏi thông tin; null khi kho không có đoạn nào liên quan hoặc không có câu trả lời kiểm chứng được.
   * Chỉ chạy khi bộ điều phối đã xác định đây là câu hỏi thông tin (không sinh trước "phòng hờ" song song với phân tích ý định).
   */
  async answer(input: { message: string; draft: ChatBookingDraft; aiEnabled: boolean; model?: string }): Promise<InfoResult | InfoNoAnswer | null> {
    const version = KnowledgeService.version;
    const chunks = await this.retrieve(input.message);
    if (!chunks.length) return null;
    const retrieval = toRetrievalTrace(chunks);
    const confidence = confidenceOf(chunks);
    // Nguồn quá xa điều được hỏi: nói chưa có thông tin luôn, không tốn lượt AI và không cho AI cơ hội suy diễn.
    if (confidence === "WEAK") return { noAnswer: true, retrieval, nearby: nearbyQuestionActions(chunks), ai: null, numericRejected: false, countSubject: null };

    // AI trả lời "không đủ căn cứ" thì tôn trọng; chỉ khi AI tắt hoặc không gọi được mới trả nguyên văn đoạn khớp nhất.
    let grounded: GroundedAnswer | null = null;
    let aiFailed = !input.aiEnabled;
    let ai: InfoResult["ai"] = null;
    let numericRejected = false;
    let countSubject: CatalogSubject | null = null;
    if (input.aiEnabled) {
      const startedAt = Date.now();
      try {
        grounded = await answerFromSources({ question: input.message, chunks, confidence, model: input.model });
        ai = { called: true, ok: true, ms: Date.now() - startedAt };
      } catch (error) {
        logger.warn("[CHATBOT_RAG] Không gọi được AI, dùng đoạn khớp nhất:", error instanceof Error ? error.message : "lỗi không rõ");
        aiFailed = true;
        ai = { called: true, ok: false, ms: Date.now() - startedAt };
      }
      // Kiểm số liệu: câu trả lời có con số không nằm trong đoạn nguồn đã dẫn thì bỏ, chuyển sang trích nguyên văn.
      if (grounded) {
        const cited = chunks.filter((item) => grounded!.sourceIds.includes(item.chunk.id)).map((item) => `${item.chunk.title} ${item.chunk.content}`);
        countSubject = ungroundedTotal(grounded.reply, cited);
        if (countSubject) grounded = null;
        else if (!staysWithinSources(grounded.reply, cited)) {
          logger.warn("[CHATBOT_RAG] Câu trả lời của AI vượt quá nội dung nguồn, bỏ.");
          grounded = null;
          aiFailed = true;
        }
        else if (!numbersAreGrounded(grounded.reply, cited)) {
          logger.warn("[CHATBOT_RAG] Câu trả lời của AI có số liệu không có trong nguồn, bỏ.");
          grounded = null;
          aiFailed = true;
          numericRejected = true;
        }
      }
    }
    const answer = grounded ?? (aiFailed ? extractiveAnswer(chunks, input.message) : null);
    if (!answer) return { noAnswer: true, retrieval, nearby: nearbyQuestionActions(chunks), ai, numericRejected, countSubject };

    const usedChunks = chunks.filter((item) => answer.sourceIds.includes(item.chunk.id)).map((item) => item.chunk);
    const followUp = await FollowUp.forChunks(usedChunks, input.message);
    const usedTypes = usedChunks.map((chunk) => chunk.sourceType);
    const hasFaq = usedTypes.includes("FAQ");
    const base = !grounded && followUp.focus && asksSchedule(input.message) ? `${answer.reply} ${SCHEDULE_HINT}` : answer.reply;
    const reply = usedTypes.includes("ARTICLE") && !base.includes(HEALTH_DISCLAIMER) ? `${base} ${HEALTH_DISCLAIMER}` : base;
    const result: InfoResult = {
      output: {
        reply,
        intent: "GENERAL_HOSPITAL_INFO",
        state: "BOOKING_GUIDE",
        nextStep: "END",
        confidence: Math.min(0.95, 0.6 + (chunks[0].similarity ?? chunks[0].coverage) * 0.35),
        draft: withFocus(input.draft, followUp.focus),
        suggestedActions: followUp.actions,
        sources: await toSources(chunks, answer.sourceIds),
        facts: await buildFactCards(followUp.focus),
      },
      source: grounded ? "AI" : hasFaq ? "FAQ" : "SYSTEM",
      sourceIds: answer.sourceIds,
      retrieval,
      ai,
      numericRejected,
    };
    // Chỉ nhớ câu trả lời do AI sinh đã qua kiểm số liệu (đường lùi rẻ sẵn); phiên bản kho đã đổi giữa chừng thì không nhớ.
    if (grounded && version === KnowledgeService.version) {
      answerCache.set(cacheKey(input.message, input.aiEnabled, input.model), result, version);
    }
    return result;
  }
}

export default new InfoFlow();
