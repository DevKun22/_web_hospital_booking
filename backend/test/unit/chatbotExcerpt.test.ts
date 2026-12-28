import assert from "node:assert/strict";
import test from "node:test";

import { departmentDoc, packageDoc } from "../../src/services/chatbot/rag/chunker.js";
import { extractiveAnswer } from "../../src/services/chatbot/rag/generator.js";
import { appScreenOf } from "../../src/services/chatbot/rag/source-screen.js";
import { fallbackSummary } from "../../src/services/chatbot/flows/article-summary.flow.js";
import FollowUp from "../../src/services/chatbot/flows/follow-up.js";
import type { KnowledgeDoc } from "../../src/services/chatbot/rag/rag.types.js";

const pack = packageDoc({
  id: "p1",
  name: "Gói khám tim mạch",
  slug: "goi-kham-tim-mach",
  summary: "Khám chuyên khoa, điện tim và siêu âm tim.",
  description: "Dành cho người hồi hộp, đau ngực.",
  note: "Nhịn ăn 8 giờ trước khi lấy máu.",
  audience: ["Người tăng huyết áp"],
  resultTime: "Có ngay sau khi thực hiện",
  faq: [
    { question: "Tôi nên mang theo gì?", answer: "Danh sách thuốc đang dùng." },
    { question: "Tôi có thể đổi giờ không?", answer: "Đổi trong mục Lịch hẹn của tôi." },
  ],
  basePrice: 800_000,
  serviceFee: 10_000,
  isBHYTSupport: true,
  department: { name: "Khoa tim mạch" },
  items: [{ name: "Điện tim ECG", price: 0, included: true }, { name: "Siêu âm tim", price: 0, included: true }],
});
const replyTo = (doc: KnowledgeDoc, question: string) =>
  extractiveAnswer([{ chunk: { id: "1", embedding: null, ...doc }, score: 1, coverage: 1, similarity: 0.9 }], question)?.reply ?? "";

test("không có AI: giới thiệu gói khám gọn, không chép cả đoạn, không lặp số liệu đã có trên thẻ", () => {
  const reply = replyTo(pack, "Tôi muốn tìm hiểu gói khám Gói khám tim mạch và lịch phù hợp.");
  assert.equal(reply, "Gói khám tim mạch. Khám chuyên khoa, điện tim và siêu âm tim. Dành cho người hồi hộp, đau ngực. Lưu ý: Nhịn ăn 8 giờ trước khi lấy máu.");
});

test("không có AI: hỏi điều gì thì trả đúng điều đó", () => {
  assert.equal(replyTo(pack, "gói khám tim mạch giá bao nhiêu"), "Gói khám tim mạch. Giá: 810.000 đồng, đã gồm phí dịch vụ và khám bác sĩ.");
  assert.equal(replyTo(pack, "Gói khám tim mạch gồm những hạng mục nào?"), "Gói khám tim mạch. Gói gồm: Điện tim ECG, Siêu âm tim.");
  assert.match(replyTo(pack, "gói khám tim mạch nên mang theo gì"), /Danh sách thuốc đang dùng/);
  const department = departmentDoc({ id: "k1", name: "Khoa tim mạch", slug: "tim-mach", description: "Khám tim mạch.", triageDescription: null, symptomKeywords: ["đau ngực"] });
  assert.match(replyTo(department, "Khi nào nên đến khám Khoa tim mạch?"), /^Khoa tim mạch\. Các vấn đề thường gặp: đau ngực\..*không thay thế chẩn đoán/);
});

test("nút sau câu trả lời về gói: hỏi lịch thì có nút chọn ngày, vừa hỏi hạng mục thì không gợi ý hỏi lại", () => {
  const topic = { type: "package" as const, id: "p1", name: "Gói khám tim mạch" };
  const labels = (question: string) => FollowUp.actionsFor(topic, [], question).map((action) => action.label);
  assert.equal(labels("tìm hiểu gói này và lịch phù hợp")[0], "Chọn ngày và đặt lịch");
  assert.ok(!labels("gói khám tim mạch gồm những gì").includes("Gói này gồm những gì?"));
  assert.ok(labels("gói khám tim mạch giá bao nhiêu").includes("Gói này gồm những gì?"));
});

test("tóm tắt bài không cần AI: mục danh sách giữ đủ ý, nội dung cấp cứu không bao giờ bị cắt", () => {
  const sign = (name: string) => `- ${name}: dấu hiệu xuất hiện đột ngột ở một bên cơ thể, cần để ý kỹ`;
  const summary = fallbackSummary({
    title: "Nhận biết đột quỵ",
    summary: null,
    content: ["## Thói quen tốt", "", "- Ngủ đủ giấc.", "- Uống đủ nước.", "", "## Quy tắc", "", ...["Mắt", "Mặt", "Tay", "Chân", "Nói"].map(sign), "- Thời gian: gọi 115 ngay."].join("\n"),
  });
  assert.match(summary, /• Thói quen tốt: Ngủ đủ giấc; Uống đủ nước\./);
  assert.match(summary, /gọi 115 ngay\.$/);
  assert.doesNotMatch(summary, /ý khác trong bài/);
});

test("nguồn mở đúng màn trong app; trang chưa có màn riêng thì để app mở web", () => {
  assert.equal(appScreenOf({ type: "ARTICLE", sourceId: "a1#2", url: "/kien-thuc/giac-ngu#thoi-quen" }), "/articles/giac-ngu");
  assert.equal(appScreenOf({ type: "DEPARTMENT", sourceId: "k1#0", url: "/chuyen-khoa/tim-mach#tong-quan" }), "/departments/k1");
  assert.equal(appScreenOf({ type: "DOCTOR", sourceId: "d1", url: "/bac-si/nguyen-van-an" }), "/doctors/d1");
  assert.equal(appScreenOf({ type: "PACKAGE", sourceId: "p1", url: "/goi-kham/tim-mach" }), "/packages/tim-mach");
  assert.equal(appScreenOf({ type: "SITE", sourceId: "s", url: "/ho-tro" }), "/support");
  assert.equal(appScreenOf({ type: "FAQ", sourceId: "f", url: "/hoi-dap" }), undefined);
  assert.equal(appScreenOf({ type: "LEGAL", sourceId: "l", url: "/dieu-khoan" }), undefined);
});
