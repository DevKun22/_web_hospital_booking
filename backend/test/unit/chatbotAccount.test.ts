import assert from "node:assert/strict";
import test from "node:test";
import { matchAccountTopics } from "../../src/services/chatbot/account/account.topics.js";
import { nluResultSchema } from "../../src/services/chatbot/ai/nlu.schema.js";
import { foldVietnamese } from "../../src/services/chatbot/rules/text-normalizer.js";

// Đường lùi khi AI không chạy: nhận đúng nguồn dữ liệu từ nhiều cách nói, không cướp câu hỏi quy định hay giá.
const topics = (message: string) => matchAccountTopics(foldVietnamese(message));

test("nhiều cách nói về tài khoản của mình được nối đúng nguồn", () => {
  assert.deepEqual(topics("tôi còn phải trả gì không"), ["INVOICE"]);
  assert.deepEqual(topics("mình được hoàn bao nhiêu"), ["INVOICE"]);
  assert.deepEqual(topics("đơn thuốc của em đâu"), ["PRESCRIPTION"]);
  assert.deepEqual(topics("kết quả của tôi có chưa"), ["MEDICAL_RECORD"]);
  assert.deepEqual(topics("cho tôi xem hóa đơn và đơn thuốc"), ["INVOICE", "PRESCRIPTION"]);
  assert.deepEqual(topics("tôi có việc gì cần làm"), ["TODO"]);
});

test("câu hỏi quy định, giá hoặc không nói về mình thì không tra tài khoản", () => {
  assert.deepEqual(topics("hoàn tiền mất bao lâu"), []);
  assert.deepEqual(topics("quy định thanh toán hóa đơn của tôi thế nào"), []);
  assert.deepEqual(topics("kết quả xét nghiệm máu bao lâu có"), []);
  assert.deepEqual(topics("tôi muốn đặt lịch khám"), []);
});

test("nguồn lạ do AI trả về bị bỏ, không làm hỏng kết quả phân tích", () => {
  const parsed = nluResultSchema.parse({ operation: "LOOKUP_ACCOUNT", entities: { accountTopics: ["INVOICE", "PASSWORD", 5] }, confidence: 0.9 });
  assert.deepEqual(parsed.entities.accountTopics, ["INVOICE"]);
});
