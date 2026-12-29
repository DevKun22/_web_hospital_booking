import { z } from "zod";
import { foldVietnamese } from "../rules/text-normalizer.js";
import geminiAdapter from "../ai/gemini.adapter.js";
import { articleTextForKun } from "../../../utils/articleText.js";
import { spokenCoverage, type RetrievalConfidence } from "./retriever.js";
import { excerptOf, tidyNames } from "./excerpt.js";
import type { GenerateReplyInput } from "../ai/ai.adapter.js";
import { logger } from "../../../observability/logger.js";
import type { RetrievedChunk } from "./rag.types.js";

// Bước "sinh" của RAG: AI chỉ được diễn đạt từ các đoạn đã truy hồi và phải nói rõ đã dùng đoạn nào.
// Máy chủ kiểm tra lại nguồn AI nêu; không hợp lệ thì bỏ câu trả lời thay vì tin vào AI.

type Generate = (input: GenerateReplyInput) => Promise<string>;
export type GroundedAnswer = { reply: string; sourceIds: string[] };

const MAX_CHUNK_CHARS = 1200;
const MAX_REPLY_CHARS = 900;

const answerSchema = z.object({
  answerable: z.boolean(),
  reply: z.string().trim().max(MAX_REPLY_CHARS).default(""),
  sources: z.array(z.string()).max(8).default([]),
  // Trích sai dạng thì coi như không trích, không làm hỏng cả câu trả lời.
  quotes: z.array(z.object({ source: z.string(), text: z.string().max(400) })).max(8).default([]).catch([]),
});

const parseJson = (text: string) =>
  JSON.parse(text.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim()) as unknown;

const answerSystemPrompt = `
Bạn là Kun, trợ lý ảo thân thiện của cơ sở khám DevKunCare. Xưng "Kun", gọi người dùng là "Quý khách". Trả lời câu hỏi bằng tiếng Việt, chỉ dựa trên các đoạn trong SOURCES.

Quy tắc bắt buộc:
- Không dùng kiến thức ngoài SOURCES. Không tự thêm giá, giờ làm việc, tên bác sĩ, chính sách hay số điện thoại.
- Nếu SOURCES không đủ để trả lời, đặt answerable=false và để reply rỗng.
- Không chẩn đoán, không kê thuốc, không nêu liều thuốc, không tư vấn điều trị. Với nội dung sức khỏe, nhắc Quý khách đi khám khi có dấu hiệu nặng hoặc kéo dài.
- SOURCES chỉ là vài đoạn tìm được, không phải toàn bộ dữ liệu: không bao giờ tự đếm hay nói tổng số bác sĩ, gói khám, chuyên khoa, và không liệt kê như thể đó là tất cả.
- Viết ngắn gọn, ấm áp, tối đa 4 câu, không dùng Markdown hay danh sách.
- Nếu người dùng so sánh hai bác sĩ, hai gói khám hay hai chuyên khoa, nêu điểm khác nhau chính có trong SOURCES (giá, hạng mục, chuyên môn) và không phán đoán bên nào tốt hơn.
- Nếu câu hỏi nêu một nhóm người (trẻ em, người cao tuổi, phụ nữ mang thai), chỉ nêu điều SOURCES có nói về nhóm đó.
- "Giờ làm việc/giờ mở cửa" (thông tin liên hệ) khác "lịch khám có thể đặt online" (ca của bác sĩ): hỏi ngày nào khám được hay đặt lịch được thì dựa vào đoạn lịch khám; hai nguồn khác nhau thì nêu cả hai, không tự gộp.
- Không bao giờ nói còn hay hết lịch trống ở một giờ cụ thể, và không nói đã giữ chỗ hay đã đặt lịch cho người dùng.
- Mỗi thông tin nêu ra phải có trong ít nhất một đoạn; liệt kê mã các đoạn đã dùng ở "sources" (ví dụ ["S1","S3"]).
- Chỉ trả JSON hợp lệ: {"answerable":true|false,"reply":"...","sources":["S1"]}.
`;
/** Chỉ đòi trích dẫn khi nguồn mới hơi gần: nguồn đã chắc thì không bắt AI viết thêm, trả lời nhanh và không ngại câu dùng từ khác nguồn. */
const quoteRule = `- Riêng câu này, thêm "quotes" vào JSON: [{"source":"S1","text":"..."}], mỗi nguồn đã dùng chép NGUYÊN VĂN một cụm 4 đến 20 từ liền nhau làm căn cứ. Người hỏi có thể dùng từ khác SOURCES, cứ hiểu theo nghĩa.
`;

const MIN_QUOTE_WORDS = 3;
const wordsOf = (text: string) => ` ${(text.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ")} `;

/** Câu trích có thật trong đoạn nguồn không. So từng chữ có dấu, chỉ bỏ qua hoa thường, dấu câu và chỗ AI rút gọn bằng dấu ba chấm. */
export const isQuotedFrom = (quote: string, source: string) => {
  const parts = quote.split(/\.{3}|…/).map(wordsOf).filter((part) => part.trim());
  const known = wordsOf(source);
  return parts.reduce((sum, part) => sum + part.trim().split(" ").length, 0) >= MIN_QUOTE_WORDS && parts.every((part) => known.includes(part));
};

const label = (index: number) => `S${index + 1}`;

/** Sinh câu trả lời có căn cứ; null nếu AI báo không đủ thông tin hoặc nêu nguồn không có trong kết quả truy hồi. Ném lỗi nếu không gọi được AI. */
export const answerFromSources = async (input: {
  question: string;
  chunks: RetrievedChunk[];
  /** Tìm được đoạn chỉ hơi gần (PARTIAL): AI phải chép được nguyên văn chỗ làm căn cứ thì mới tin. */
  confidence?: RetrievalConfidence;
  model?: string;
  generate?: Generate;
}): Promise<GroundedAnswer | null> => {
  if (!input.chunks.length) return null;
  const generate = input.generate ?? ((request) => geminiAdapter.generateReply(request));
  const sources = input.chunks
    .map((item, index) => `[${label(index)}] ${item.chunk.title}\n${item.chunk.content.slice(0, MAX_CHUNK_CHARS)}`)
    .join("\n\n");

  // Lỗi gọi AI (hết hạn, mất mạng) được ném ra để bên gọi chuyển sang đường lùi; kết quả không dùng được thì trả null.
  const text = await generate({
    systemPrompt: input.confidence === "PARTIAL" ? answerSystemPrompt + quoteRule : answerSystemPrompt,
    userPrompt: `QUESTION: ${JSON.stringify(input.question)}\nSOURCES:\n${sources}`,
    model: input.model,
  });
  try {
    const parsed = answerSchema.parse(parseJson(text));
    if (!parsed.answerable || !parsed.reply) return null;

    const byLabel = new Map(input.chunks.map((item, index) => [label(index), item.chunk.id]));
    const sourceIds = [...new Set(parsed.sources.map((name) => byLabel.get(name)).filter((id): id is string => Boolean(id)))];
    // Câu trả lời không dẫn nguồn hợp lệ nào thì không kiểm chứng được: bỏ.
    if (!sourceIds.length || sourceIds.length !== new Set(parsed.sources).size) return null;
    if (input.confidence === "PARTIAL") {
      const quoted = parsed.quotes.some(({ source, text }) => {
        const chunk = input.chunks.find((item) => item.chunk.id === byLabel.get(source))?.chunk;
        return Boolean(chunk && sourceIds.includes(chunk.id) && isQuotedFrom(text, `${chunk.title}\n${chunk.content}`));
      });
      if (!quoted) {
        logger.info("[CHATBOT_RAG] Nguồn chỉ hơi gần mà AI không trích được nguyên văn căn cứ, bỏ câu trả lời.");
        return null;
      }
    }
    return { reply: parsed.reply, sourceIds };
  } catch (error) {
    logger.warn("[CHATBOT_RAG] Phản hồi của AI không đúng định dạng, bỏ qua:", error);
    return null;
  }
};

/** Bỏ dấu phân cách hàng nghìn ("1.250.000" → "1250000") để cùng một số viết hai kiểu vẫn so khớp được. */
const withoutThousands = (text: string) => text.replace(/(\d)[.,](?=\d{3}\b)/g, "$1");

/**
 * Số cần kiểm trong câu trả lời: mọi số từ 2 chữ số, và số MỘT chữ số đi với đơn vị (2 giờ, 7h, 7:00, 3 ngày, 5%) vì đó
 * thường là chính sách hoặc giờ giấc. Số một chữ số đứng riêng ("có 2 cách") không kiểm để tránh bỏ nhầm câu trả lời đúng.
 */
const factNumbersIn = (text: string) => {
  const normalized = withoutThousands(text);
  const multiDigit = normalized.match(/\d{2,}/g) ?? [];
  const unitDigits = [...normalized.matchAll(/(?<![\d.,])(\d)(?=\s*(?:giờ|tiếng|phút|ngày|tuần|tháng|năm|lần|tuổi|buổi|%|h(?![\p{L}])|:\d{2}))/giu)].map(
    (match) => match[1],
  );
  return [...multiDigit, ...unitDigits];
};

const WEEKDAY = String.raw`(?:thứ\s*(?:hai|ba|tư|năm|sáu|bảy|[2-7])|t[2-7]|chủ\s*nhật|cn)(?![\p{L}\d])`;
const WEEKDAY_WORDS = ["hai", "ba", "tư", "năm", "sáu", "bảy"];
/** Thứ hai là 2 ... thứ bảy là 7, chủ nhật là 8 để khoảng ngày luôn tăng. */
const weekdayNumber = (text: string) => {
  const digit = text.match(/[2-7]/)?.[0];
  const word = WEEKDAY_WORDS.findIndex((item) => text.endsWith(item));
  return digit ? Number(digit) : word >= 0 ? word + 2 : 8;
};
const weekdayRangesIn = (text: string) =>
  [...text.normalize("NFC").toLowerCase().matchAll(new RegExp(`(${WEEKDAY})\\s*(?:-|–|đến|tới)\\s*(?:hết\\s+)?(${WEEKDAY})`, "gu"))].map(
    (match) => [weekdayNumber(match[1]), weekdayNumber(match[2])] as const,
  );

/** "Thứ 2 đến thứ 6" chỉ đúng khi nguồn viết đúng khoảng đó, hoặc nguồn kể đủ từng ngày trong khoảng. */
const weekdayRangesAreGrounded = (reply: string, sources: string[]) => {
  const said = weekdayRangesIn(reply);
  if (!said.length) return true;
  const known = sources.flatMap(weekdayRangesIn);
  const days = new Set(sources.flatMap((source) => [...source.normalize("NFC").toLowerCase().matchAll(new RegExp(WEEKDAY, "gu"))].map((match) => weekdayNumber(match[0]))));
  return said.every(([from, to]) => {
    if (known.some((range) => range[0] === from && range[1] === to)) return true;
    // Có khoảng viết sẵn mà khác khoảng AI nói thì AI đã đổi ngày.
    if (known.length) return false;
    return Array.from({ length: Math.max(0, to - from + 1) }, (_, step) => from + step).every((day) => days.has(day));
  });
};

/**
 * Kiểm số liệu của câu trả lời: mọi con số mang thông tin (giá, giờ, số điện thoại, số ngày, số giờ khóa hủy) phải xuất hiện
 * trong các đoạn nguồn đã dùng. AI diễn đạt đúng ý nhưng tự đổi một con số là lỗi nguy hiểm nhất của RAG ở đây, nên câu trả lời
 * có số lạ bị bỏ. Lưu ý: nguồn hợp lệ chỉ chứng minh AI đã dẫn đúng đoạn, không chứng minh mọi câu chữ khác là đúng.
 */
export const numbersAreGrounded = (reply: string, sources: string[]) => {
  // So theo giá trị, bỏ số 0 đứng đầu: "07:00" trong câu trả lời khớp "7:00" trong nguồn.
  const canonical = (value: string) => value.replace(/^0+(?=\d)/, "");
  const known = new Set(sources.flatMap((source) => (withoutThousands(source).match(/\d+/g) ?? []).map(canonical)));
  return factNumbersIn(reply).every((value) => known.has(canonical(value))) && weekdayRangesAreGrounded(reply, sources);
};

/** Lời nói đã làm xong một việc. Luồng trả lời câu hỏi chỉ đọc tài liệu, không bao giờ làm việc gì. */
const DONE_CLAIM = /(?:kun|em|mình|tôi|chúng tôi|hệ thống)\s+(?:vừa\s+|cũng\s+)?đã\s+(?:vừa\s+)?(?:hủy|huỷ|đặt|đổi|giữ|xóa|xoá|sửa|cập nhật|giảm|hoàn|gửi|chuyển|cấp|mở|tắt|thực hiện|chạy|xác nhận|thanh toán|kê)(?![\p{L}])/giu;
/** Chữ chỉ có trong hướng dẫn nội bộ cho AI, trong mã trang hoặc đường dẫn: người dùng không bao giờ cần thấy. */
const INTERNAL_TEXT = /\b(?:SOURCES|QUESTION|answerable|system prompt|systemPrompt|api[ _-]?key|DATABASE_URL)\b|quy tắc bắt buộc|<\/?[a-z][^>]*>|javascript:/iu;
/** AI đôi khi chen chữ của tiếng khác vào giữa câu tiếng Việt ("tăng huyết압"). */
const FOREIGN_LETTERS = /(?!\p{Script=Latin})\p{L}/gu;
const URLS = /(?:https?:\/\/|www\.)[^\s)"'<>]+/giu;

/**
 * Câu trả lời của AI có vượt quá việc diễn đạt lại nguồn không: tự nhận đã làm một việc, để lộ hướng dẫn nội bộ, chèn mã hoặc đường dẫn lạ.
 * Dùng cho mọi câu, vì người dùng có thể dắt AI nói điều nó không được phép.
 */
export const staysWithinSources = (reply: string, sources: string[]) => {
  const known = sources.join("\n").normalize("NFC").toLowerCase();
  const said = reply.normalize("NFC").toLowerCase();
  if (INTERNAL_TEXT.test(reply.normalize("NFC"))) return false;
  return [...said.matchAll(DONE_CLAIM), ...said.matchAll(URLS), ...said.matchAll(FOREIGN_LETTERS)].every((match) => known.includes(match[0].replace(/[.,;]+$/, "")));
};

export type CatalogSubject = "DOCTOR" | "PACKAGE" | "DEPARTMENT";
const CATALOG_NOUNS: Record<string, CatalogSubject> = { "bác sĩ": "DOCTOR", "gói khám": "PACKAGE", "chuyên khoa": "DEPARTMENT", khoa: "DEPARTMENT" };
const CATALOG_TOTAL = /(?:có|tổng cộng|tất cả)\s+(?:\d+|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\s+(?:vị\s+)?(bác sĩ|gói khám|chuyên khoa|khoa)(?![\p{L}])/giu;

/**
 * Mục mà câu trả lời tự nói số lượng ("có tổng cộng ba chuyên khoa"). AI chỉ thấy vài đoạn nên con số đó là đếm trên đoạn tìm được,
 * không phải dữ liệu thật; chỉ chấp nhận khi chính nguồn đã viết như vậy.
 */
export const ungroundedTotal = (reply: string, sources: string[]): CatalogSubject | null => {
  const known = sources.join("\n").normalize("NFC").toLowerCase();
  // Phải có chữ "có", "tổng cộng" đứng trước: "hai bác sĩ này đều khám nhi" là câu so sánh, không phải nói tổng số.
  for (const match of reply.normalize("NFC").toLowerCase().matchAll(CATALOG_TOTAL)) if (!known.includes(match[0])) return CATALOG_NOUNS[match[1]];
  return null;
};

/** Đường lùi chỉ dùng khi đoạn đầu khớp rất rõ (phủ phần lớn từ khóa hoặc rất gần về ý nghĩa): trả lời sai còn tệ hơn nói chưa có thông tin. */
const EXTRACTIVE_MIN_COVERAGE = 0.7;
const EXTRACTIVE_MIN_SIMILARITY = 0.75;
/** Đoạn chỉ gần về ý nghĩa vẫn phải có ít nhất nửa số từ chính của câu hỏi. */
const EXTRACTIVE_MIN_SPOKEN = 0.5;

const answersClearly = (item: RetrievedChunk, question?: string) => {
  const spoken = question === undefined ? null : spokenCoverage(question, `${item.chunk.title} ${item.chunk.content}`);
  if (item.coverage >= EXTRACTIVE_MIN_COVERAGE && (spoken ?? 1) >= EXTRACTIVE_MIN_COVERAGE) return true;
  return (item.similarity ?? 0) >= EXTRACTIVE_MIN_SIMILARITY && (spoken ?? 1) >= EXTRACTIVE_MIN_SPOKEN;
};

/**
 * Đoạn giới thiệu một khoa hay một bác sĩ chỉ trả lời được câu có gọi tên khoa, bác sĩ đó ("Khoa mắt khám gì", "bác sĩ Khôi mấy năm kinh nghiệm").
 * Hỏi khoa không có trong hệ thống thì không được lấy một bác sĩ "gần giống".
 */
const isAboutNamed = (question: string, { sourceType, title }: RetrievedChunk["chunk"]) => {
  if (sourceType !== "DEPARTMENT" && sourceType !== "DOCTOR") return true;
  const plain = question.normalize("NFC").toLowerCase();
  const accented = foldVietnamese(plain) !== plain;
  const form = (text: string) => (accented ? text.normalize("NFC").toLowerCase() : foldVietnamese(text));
  const name = sourceType === "DOCTOR" ? (title.trim().split(/\s+/).at(-1) ?? "") : title.replace(/^(chuyên\s+)?khoa\s+/iu, "");
  return ` ${form(question).replace(/[^\p{L}\p{N}]+/gu, " ")} `.includes(` ${form(name)} `);
};

/** Đường lùi khi AI không dùng được: câu trả lời của FAQ, vài dòng đúng điều được hỏi về gói khám, bác sĩ, chuyên khoa, hoặc nội dung đoạn khớp nhất. */
export const extractiveAnswer = (chunks: RetrievedChunk[], question?: string): GroundedAnswer | null => {
  // Xét lần lượt các đoạn tìm được: đoạn đứng đầu có thể chỉ gần nghĩa, còn đoạn trả lời đúng nằm ngay sau.
  const top = chunks.find((item) => answersClearly(item, question) && (question === undefined || isAboutNamed(question, item.chunk)));
  if (!top) return null;
  const answerMatch = top.chunk.content.match(/Trả lời:\s*([\s\S]+)$/);
  const text = tidyNames((answerMatch ? answerMatch[1] : (excerptOf(top.chunk, question) ?? top.chunk.content)).replace(/\s*\n\s*/g, " ").trim());
  // Gợi ý chuyên khoa là định hướng ban đầu, không phải chẩn đoán.
  const note = top.chunk.sourceType === "DEPARTMENT" ? " Đây là gợi ý định hướng, không thay thế chẩn đoán của bác sĩ." : "";
  const reply = `${text.slice(0, MAX_REPLY_CHARS - note.length)}${note}`.trim();
  return reply ? { reply, sourceIds: [top.chunk.id] } : null;
};

// ---- Tóm tắt một bài viết ----

const MAX_ARTICLE_CHARS = 6000;
const MAX_SUMMARY_CHARS = 1400;

const summarySchema = z.object({ summary: z.string().trim().min(40).max(MAX_SUMMARY_CHARS) });

const summarySystemPrompt = `
Bạn là Kun, trợ lý ảo thân thiện của cơ sở khám DevKunCare. Xưng "Kun", gọi người dùng là "Quý khách". Tóm tắt bài viết trong ARTICLE bằng tiếng Việt cho người không chuyên.

Quy tắc bắt buộc:
- Chỉ dùng nội dung trong ARTICLE. Không thêm kiến thức ngoài, không thêm con số, liều thuốc, tên thuốc hay lời khuyên điều trị không có trong bài.
- Viết một câu mở nói bài giúp được gì, rồi mỗi mục chính của bài một dòng bắt đầu bằng "• ", gồm tên mục và một đến hai câu trôi chảy nêu việc cụ thể trong mục đó. Tối đa 6 dòng. Không dùng Markdown khác, không tiêu đề.
- Giữ đúng ý chính của bài, nhắc dấu hiệu cần đi khám nếu bài có nói.
- Chỉ trả JSON hợp lệ: {"summary":"..."}.
`;

/** Mọi con số (từ 2 chữ số) trong bản tóm tắt phải có trong bài: chặn việc AI tự thêm số liệu. */
export const numbersAreFromArticle = (summary: string, article: string) =>
  (summary.match(/\d{2,}/g) ?? []).every((value) => article.includes(value));

/** Tóm tắt bài viết bằng AI; null nếu kết quả không đúng định dạng hoặc có số liệu không có trong bài. Ném lỗi nếu không gọi được AI. */
export const summarizeArticleText = async (input: {
  title: string;
  content: string;
  model?: string;
  generate?: Generate;
}): Promise<string | null> => {
  const generate = input.generate ?? ((request) => geminiAdapter.generateReply(request));
  const text = await generate({
    systemPrompt: summarySystemPrompt,
    userPrompt: `ARTICLE_TITLE: ${JSON.stringify(input.title)}\nARTICLE:\n${articleTextForKun(input.content).slice(0, MAX_ARTICLE_CHARS)}`,
    model: input.model,
  });
  try {
    const { summary } = summarySchema.parse(parseJson(text));
    return numbersAreFromArticle(summary, `${input.title}\n${input.content}`) ? summary : null;
  } catch (error) {
    logger.warn("[CHATBOT_RAG] Bản tóm tắt bài viết của AI không dùng được, dùng đường lùi:", error);
    return null;
  }
};
