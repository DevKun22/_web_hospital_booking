import assert from "node:assert/strict";
import test from "node:test";
import { asksForRelative, directAccountTopics, matchAccountTopics, matchPeriod, matchStatuses } from "../../src/services/chatbot/account/account.topics.js";
import { nluResultSchema } from "../../src/services/chatbot/ai/nlu.schema.js";
import { foldVietnamese } from "../../src/services/chatbot/rules/text-normalizer.js";
import { hasEmergencySignal } from "../../src/services/chatbot/rules/emergency-detector.js";
import { routeByRules } from "../../src/services/chatbot/router/route.js";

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

test("gọi thẳng tên mục thì nhận ngay, câu còn chữ khác thì để AI hiểu", () => {
  const direct = (message: string) => directAccountTopics(foldVietnamese(message));
  assert.deepEqual(direct("Hoá đơn"), ["INVOICE"]);
  assert.deepEqual(direct("đơn thuốc chờ cấp"), ["PRESCRIPTION"]);
  assert.deepEqual(direct("cho tôi xem hóa đơn chưa thanh toán tháng này"), ["INVOICE"]);
  assert.deepEqual(direct("Lịch hẹn sắp tới"), ["APPOINTMENT"]);
  assert.deepEqual(direct("Việc cần làm"), ["TODO"]);
  assert.deepEqual(direct("hủy lịch hẹn"), []);
  assert.deepEqual(direct("quy định hóa đơn điện tử"), []);
  assert.deepEqual(direct("đặt lịch khám"), []);
});

test("trạng thái, thời gian và người thân đọc được từ câu", () => {
  assert.deepEqual(matchStatuses(foldVietnamese("hóa đơn chưa trả"), ["INVOICE"]), ["UNPAID"]);
  assert.deepEqual(matchStatuses(foldVietnamese("lịch đã hủy"), ["APPOINTMENT"]), ["CANCELLED"]);
  assert.equal(matchPeriod(foldVietnamese("tháng trước"), "2026-01-15")?.from, "2025-12-01");
  assert.equal(matchPeriod(foldVietnamese("tuần này"), "2026-12-23")?.from, "2026-12-21");
  assert.equal(asksForRelative(foldVietnamese("lịch của con tôi")), true);
  assert.equal(asksForRelative(foldVietnamese("lịch của tôi")), false);
});

test("câu hỏi thông tin không bị nhầm là làm lại hay hỏi khả năng", () => {
  const route = (message: string) => routeByRules(message);
  assert.notEqual(route("làm lại xét nghiệm máu có mất phí không"), "RESET");
  assert.notEqual(route("bắt đầu lại điều trị thì khám khoa nào"), "RESET");
  assert.notEqual(route("bảo hiểm y tế hỗ trợ gì"), "CAPABILITIES");
  assert.notEqual(route("khám tổng quát giúp được gì"), "CAPABILITIES");
  assert.equal(route("làm lại từ đầu"), "RESET");
  assert.equal(route("bạn làm được gì"), "CAPABILITIES");
});

test("triệu chứng nguy cấp được nhận", () => {
  for (const message of ["tức ngực không thở được", "chảy máu không cầm được", "người nhà tôi bất tỉnh rồi", "bị sốc phản vệ", "uống nhầm thuốc diệt chuột"]) {
    assert.equal(hasEmergencySignal(foldVietnamese(message)), true, message);
  }
});
