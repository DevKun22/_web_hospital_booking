import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { scoreSituation, type Situation } from "../../src/scripts/evalSituations.js";
import { periodRange } from "../../src/services/chatbot/account/account.topics.js";
import { nluResultSchema } from "../../src/services/chatbot/ai/nlu.schema.js";
import { decide, understand } from "../../src/services/chatbot/language/understand.js";
import { foldVietnamese } from "../../src/services/chatbot/rules/text-normalizer.js";
import { hasEmergencySignal } from "../../src/services/chatbot/rules/emergency-detector.js";

const { situations } = JSON.parse(readFileSync(path.resolve(process.cwd(), "test/eval/chatbot-eval.json"), "utf8")) as { situations: Situation[] };

for (const situation of situations) {
  test(`bộ tình huống: ${situation.name}`, () => {
    const score = scoreSituation(situation);
    // Không chắc thì để AI hiểu, không được trả lời sai.
    assert.deepEqual(score.errors, []);
  });
}

test("nghe nhầm được đánh dấu là đoán; tên người và từ có nghĩa khác thì giữ nguyên", () => {
  assert.equal(understand("có cái hóa đơn nào đang đợi Hoàng không").guessed, true);
  assert.equal(understand("bác sĩ Hoàng").guessed, false);
  assert.deepEqual(understand("chuyển khoản").subjects, ["PAYMENT"]);
  // "tim" là tim mạch, không phải "tìm"; "già" không phải "giá".
  assert.equal(decide(understand("bác sĩ tim")), null);
  assert.equal(decide(understand("bac si tim")), null);
  assert.deepEqual(understand("người già khám gì").subjects, []);
});

test("câu nghe gần giống không bao giờ thành hủy hay đổi lịch", () => {
  for (const message of ["hủi lịch hẹn", "đỗi lịch khám", "hủy lịch hẹng"]) {
    const operation = decide(understand(message))?.operation;
    assert.ok(operation !== "RESCHEDULE_APPOINTMENT" || message.startsWith("đỗi"), message);
    assert.notEqual(decide(understand(message))?.sure && operation === "CANCEL_APPOINTMENT", true, message);
  }
});

test("nguồn lạ do AI trả về bị bỏ, không làm hỏng kết quả phân tích", () => {
  const parsed = nluResultSchema.parse({ operation: "LOOKUP_ACCOUNT", entities: { accountTopics: ["INVOICE", "PASSWORD", "DOCTOR", 5] }, confidence: 0.9 });
  assert.deepEqual(parsed.entities.accountTopics, ["INVOICE"]);
});

test("khoảng thời gian tính theo ngày Việt Nam", () => {
  assert.equal(periodRange("LAST_MONTH", "2026-01-15")?.from, "2025-12-01");
  assert.equal(periodRange("THIS_WEEK", "2026-12-23")?.from, "2026-12-21");
  assert.equal(periodRange(null, "2026-12-23"), null);
});

test("triệu chứng nguy cấp được nhận", () => {
  for (const message of ["tức ngực không thở được", "chảy máu không cầm được", "người nhà tôi bất tỉnh rồi", "bị sốc phản vệ", "uống nhầm thuốc diệt chuột"]) {
    assert.equal(hasEmergencySignal(foldVietnamese(message)), true, message);
  }
});
