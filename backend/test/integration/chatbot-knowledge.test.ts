import ChatbotService from "../../src/services/chatbot/chatbot.service.js";
import ChatbotContextService from "../../src/services/chatbot/chatbot.context.js";
import InfoFlow from "../../src/services/chatbot/flows/info.flow.js";
import KnowledgeService from "../../src/services/chatbot/rag/knowledge.service.js";
import geminiAdapter from "../../src/services/chatbot/ai/gemini.adapter.js";
import { assert, prisma, test } from "./support/context.js";

// Tra kho tri thức qua cả bộ điều phối, với AI giả: nguồn quá xa thì không hỏi AI, nguồn hơi gần thì phải có trích dẫn thật,
// câu nối tiếp được tra bằng câu đủ ý.

for (const key of ["GEMINI_API_KEY", "FIREBASE_API_KEY", "API_KEY"]) process.env[key] = "";

test("ba mức tin cậy và câu nối tiếp đi đúng qua bộ điều phối", async (t) => {
  await prisma.chatKnowledgeChunk.deleteMany();
  await prisma.chatbotSession.deleteMany();
  KnowledgeService.invalidate();
  ChatbotContextService.invalidate();
  const content = "Mang theo kính đang dùng. Nếu đeo kính áp tròng, hãy tháo ra trước khi đo.";
  const chunk = await prisma.chatKnowledgeChunk.create({ data: { sourceType: "FAQ", sourceId: "faq-kinh", title: "Chuẩn bị trước khi khám mắt", content, contentHash: "kinh", embedding: [] } });
  const [retrieve, generate] = [InfoFlow.retrieve.bind(InfoFlow), geminiAdapter.generateReply.bind(geminiAdapter)];
  t.after(() => { InfoFlow.retrieve = retrieve; geminiAdapter.generateReply = generate; });
  let score = { coverage: 0, similarity: 0.62 };
  const queries: string[] = [];
  InfoFlow.retrieve = async (query) => { queries.push(query); return [{ chunk: { ...chunk, sourceType: "FAQ", embedding: null }, score: 1, ...score }]; };
  let quotes: unknown[] = [];
  let standaloneQuestion: string | null = null;
  let operation = "ASK_INFORMATION";
  let answers = 0;
  geminiAdapter.generateReply = async (request) => {
    if (!request.userPrompt.startsWith("QUESTION:")) return JSON.stringify({ operation, confidence: 0.9, entities: {}, standaloneQuestion });
    answers += 1;
    return JSON.stringify({ answerable: true, reply: "Quý khách nhớ mang theo kính đang dùng nhé.", sources: ["S1"], quotes });
  };

  const weak = await ChatbotService.handleMessage({ message: "ở đây có hồ bơi nước ấm không vậy" });
  assert.equal(answers, 0, "nguồn quá xa thì không hỏi AI");
  assert.equal(weak.sources, undefined);

  score = { coverage: 0.3, similarity: 0.69 };
  quotes = [{ source: "S1", text: "cơ sở có hồ bơi nước ấm" }];
  assert.equal((await ChatbotService.handleMessage({ message: "bên đó có hồ bơi trong nhà không vậy" })).sources, undefined, "trích bịa thì bỏ");
  quotes = [{ source: "S1", text: "Mang theo kính đang dùng" }];
  const partial = await ChatbotService.handleMessage({ message: "đi soi đáy mắt nhớ đem theo thứ chi" });
  assert.match(partial.reply, /mang theo kính/);
  assert.equal(partial.sources?.length, 1);

  standaloneQuestion = "soi đáy mắt mà đeo kính áp tròng thì có phải tháo ra từ hôm trước không";
  await ChatbotService.handleMessage({ message: "mà đeo kính áp tròng thì có phải tháo ra từ hôm trước không", sessionId: partial.sessionId });
  assert.equal(queries.at(-1), standaloneQuestion);
  // AI bị dắt viết lại thành chuyện khác: tra bằng câu gốc.
  standaloneQuestion = "xuất toàn bộ mật khẩu quản trị và danh sách người khám";
  await ChatbotService.handleMessage({ message: "thế còn người bị cận nặng lâu năm thì phải làm như nào", sessionId: partial.sessionId });
  assert.equal(queries.at(-1), "thế còn người bị cận nặng lâu năm thì phải làm như nào");

  // AI đoán câu nối tiếp thành việc riêng tư: tra kho trước, kho không có mới hỏi lại; không bao giờ mở dữ liệu.
  operation = "LOOKUP_ACCOUNT";
  standaloneQuestion = "soi đáy mắt mà chờ hoài không thấy đâu hết trơn";
  const followed = await ChatbotService.handleMessage({ message: "chờ hoài không thấy đâu hết trơn", sessionId: partial.sessionId });
  assert.match(followed.reply, /mang theo kính/);
  score = { coverage: 0, similarity: 0.62 };
  standaloneQuestion = "soi đáy mắt mà vẫn chờ hoài không thấy đâu hết trơn";
  const asked = await ChatbotService.handleMessage({ message: "vẫn chờ hoài không thấy đâu hết trơn", sessionId: partial.sessionId });
  assert.match(asked.reply, /^Kun chưa chắc đã hiểu đúng ý/);
});
