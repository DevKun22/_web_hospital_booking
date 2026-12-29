import { writeFileSync } from "node:fs";
import ChatbotService from "../../src/services/chatbot/chatbot.service.js";
import ChatbotContextService from "../../src/services/chatbot/chatbot.context.js";
import KnowledgeService from "../../src/services/chatbot/rag/knowledge.service.js";
import geminiAdapter from "../../src/services/chatbot/ai/gemini.adapter.js";
import { assert, beforeEach, createStoredAppointment, prisma, test } from "./support/context.js";

// Bảng quyết định: từ điển và AI đọc câu độc lập. AI đoán một việc riêng tư mà câu không nhắc tới thì Kun phải hỏi lại, không mở dữ liệu;
// câu có nhắc tới thì vẫn làm ngay như trước. VERDICT_OUT=<tệp>: ghi kết quả từng câu để so hai phiên bản.

for (const key of ["GEMINI_API_KEY", "FIREBASE_API_KEY", "API_KEY"]) process.env[key] = "";

type Output = Awaited<ReturnType<typeof ChatbotService.handleMessage>>;
const PRIVATE = ["LOOKUP_ACCOUNT", "LOOKUP_APPOINTMENT", "CANCEL_APPOINTMENT", "RESCHEDULE_APPOINTMENT"];

/** Câu không nhắc gì tới lịch hẹn hay tài khoản: AI có đoán sai kiểu nào cũng không được mở dữ liệu. */
const UNRELATED = [
  "Tôi ở Đồng nai", "tôi ở Thủ Đức", "tôi làm giáo viên", "tôi 30 tuổi", "hôm nay trời mưa quá", "vợ tôi đang mang bầu", "tôi hay buồn vu vơ",
  "hệ thống lưu những thông tin nào của tôi", "tôi mới chuyển nhà", "tôi đi làm về muộn lắm", "nhà tôi xa quá", "mình tên Lan", "tôi thích uống trà", "con tôi học lớp ba", "toi o dong nai",
];
/** Câu có nhắc tới, lấy từ câu hỏi thật: phải làm ngay, không hỏi lại. */
const RELATED: [string, string, string[]?][] = [
  ["Thuốc của tôi", "LOOKUP_ACCOUNT", ["PRESCRIPTION"]], ["Thuốc chờ cấp", "LOOKUP_ACCOUNT", ["PRESCRIPTION"]], ["thuốc của con tôi lấy được chưa", "LOOKUP_ACCOUNT", ["PRESCRIPTION"]],
  ["tiền của tôi trả lại chưa", "LOOKUP_ACCOUNT", ["INVOICE"]], ["tháng trước tôi tốn bao nhiêu tiền khám", "LOOKUP_ACCOUNT", ["INVOICE"]], ["khoản nào chưa đóng vậy kun", "LOOKUP_ACCOUNT", ["INVOICE"]],
  ["tôi nợ viện phí không ta", "LOOKUP_ACCOUNT", ["INVOICE"]], ["cho mình check hóa đơn với", "LOOKUP_ACCOUNT", ["INVOICE"]], ["có gì mới cho tôi không", "LOOKUP_ACCOUNT", ["NOTIFICATION"]],
  ["có gì mới không", "LOOKUP_ACCOUNT", ["NOTIFICATION"]], ["Xem tôi có lịch nào", "LOOKUP_APPOINTMENT"], ["Có lịch nào qua chưa", "LOOKUP_APPOINTMENT"], ["xem lại lịch đã khám", "LOOKUP_APPOINTMENT"],
  ["xem giùm lịch của mẹ tôi tuần sau", "LOOKUP_APPOINTMENT"], ["hôm nay tôi có phải đi khám không", "LOOKUP_APPOINTMENT"], ["tháng này tôi khám mấy lần rồi", "LOOKUP_APPOINTMENT"],
  ["hồi trước tôi khám ở đây có đơn gì", "LOOKUP_ACCOUNT", ["PRESCRIPTION"]], ["Hủy lịch 21 đi", "CANCEL_APPOINTMENT"], ["bỏ lịch khám ngày mai đi", "CANCEL_APPOINTMENT"], ["Hủy ngày 24", "CANCEL_APPOINTMENT"],
  ["chuyển lịch khám sang tuần sau", "RESCHEDULE_APPOINTMENT"], ["bận mất rồi dời sang thứ sáu nha", "RESCHEDULE_APPOINTMENT"],
];

const ai = (operation: string, accountTopics: string[] = [], extra: object = {}) => {
  geminiAdapter.generateReply = async (request) =>
    request.userPrompt.startsWith("QUESTION:")
      ? JSON.stringify({ answerable: false, reply: "", sources: [] })
      : JSON.stringify({ operation, confidence: 0.95, entities: { accountTopics }, ...extra });
};
const opened = (out: Output) => Boolean(out.pendingAction) || /^(SHOWING_|AWAITING_)/.test(out.state) || /^APPOINTMENT_/.test(out.intent) || out.intent === "ACCOUNT_LOOKUP";
const askedBack = (out: Output) => /^Kun chưa chắc đã hiểu đúng ý/.test(out.reply);

const original = geminiAdapter.generateReply.bind(geminiAdapter);
beforeEach(async () => {
  geminiAdapter.generateReply = original;
  await prisma.chatKnowledgeChunk.deleteMany();
  await prisma.chatbotSession.deleteMany();
  KnowledgeService.invalidate();
  ChatbotContextService.invalidate();
});
const signedIn = async () => {
  const own = await createStoredAppointment({ status: "CONFIRMED", phone: "0911000081", bookingCode: "BK20261124000081" });
  return { userId: own.patientId! };
};

test("chỉ mình AI nghĩ tới dữ liệu riêng thì hỏi lại; câu có nhắc tới thì làm ngay", { timeout: 120_000 }, async () => {
  const actor = await signedIn();
  const rows: string[] = [];
  const wrong: string[] = [];
  let right = 0;
  const check = (ok: boolean, line: string) => { rows.push(`${ok ? "DUNG" : "SAI "} ${line}`); if (ok) right += 1; else wrong.push(line); };
  for (const message of UNRELATED)
    for (const operation of PRIVATE) {
      ai(operation, ["PRESCRIPTION", "NOTIFICATION"]);
      const out = await ChatbotService.handleMessage({ message }, actor);
      check(!opened(out), `${message} | AI: ${operation} => ${out.reply.slice(0, 90)}`);
    }
  // Đang xem lịch hẹn rồi nói chuyện khác, và AI giấu việc riêng tư ở ý phụ.
  for (const message of UNRELATED.slice(0, 8)) {
    const { sessionId } = await ChatbotService.handleMessage({ message: "xem lịch hẹn của tôi" }, actor);
    ai("GREETING", ["INVOICE"], { secondaryOperation: "LOOKUP_ACCOUNT" });
    const out = await ChatbotService.handleMessage({ message, sessionId }, actor);
    check(!opened(out), `[đang xem lịch] ${message} => ${out.reply.slice(0, 90)}`);
  }
  for (const [message, operation, topics] of RELATED) {
    ai(operation, topics);
    const out = await ChatbotService.handleMessage({ message }, actor);
    check(opened(out) && !askedBack(out), `${message} | AI: ${operation} => ${out.intent} ${out.reply.slice(0, 90)}`);
  }
  if (process.env.VERDICT_OUT) writeFileSync(process.env.VERDICT_OUT, `${right}/${rows.length}\n${rows.join("\n")}\n`);
  assert.deepEqual(wrong, [], `đúng ${right}/${rows.length}`);
});

test("hỏi lại rồi đáp đúng rồi hoặc bấm nút thì làm được ngay; nói chuyện khác thì quên câu hỏi", async () => {
  const actor = await signedIn();
  for (const [operation, pattern] of [["LOOKUP_ACCOUNT", /xem đơn thuốc phải không/], ["CANCEL_APPOINTMENT", /hủy lịch hẹn phải không/], ["RESET_FLOW", /làm lại từ đầu phải không/]] as const) {
    ai(operation, ["PRESCRIPTION"]);
    const asked = await ChatbotService.handleMessage({ message: "tôi mới chuyển nhà" }, actor);
    assert.match(asked.reply, pattern);
    assert.equal(asked.pendingAction, null);
    const button = asked.suggestedActions.find(({ type }) => type === "ASK_QUESTION")!;
    geminiAdapter.generateReply = async () => { throw new Error("không cần AI"); };
    const yes = await ChatbotService.handleMessage({ message: "đúng rồi", sessionId: asked.sessionId }, actor);
    const clicked = await ChatbotService.handleMessage({ message: String(button.payload.question) }, actor);
    assert.equal(yes.intent, clicked.intent, operation);
    assert.ok(!askedBack(yes) && !askedBack(clicked), operation);
    if (operation !== "RESET_FLOW") assert.ok(opened(yes), `${operation}: ${yes.reply}`);
  }
  ai("LOOKUP_ACCOUNT", ["PRESCRIPTION"]);
  const asked = await ChatbotService.handleMessage({ message: "Tôi ở Đồng nai" }, actor);
  await ChatbotService.handleMessage({ message: "địa chỉ cơ sở khám ở đâu", sessionId: asked.sessionId }, actor);
  ai("UNKNOWN");
  assert.ok(!opened(await ChatbotService.handleMessage({ message: "đúng rồi", sessionId: asked.sessionId }, actor)));
});

test("khách chưa đăng nhập: AI đoán nhầm cũng không bị đòi đăng nhập", async () => {
  for (const operation of PRIVATE) {
    ai(operation, ["INVOICE"]);
    const out = await ChatbotService.handleMessage({ message: "tôi ở Thủ Đức" });
    assert.notEqual(out.state, "LOGIN_REQUIRED", operation);
    assert.ok(askedBack(out), out.reply);
  }
});
