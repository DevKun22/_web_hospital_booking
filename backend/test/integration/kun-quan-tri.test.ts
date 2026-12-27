import { randomUUID } from "node:crypto";
import { afterEach } from "node:test";
import { assert, authCookie, beforeEach, dashboardCall, fixture, http, prisma, test } from "./support/context.js";

// Quản trị Kun: danh sách câu cần xử lý, duyệt và dùng lại bản cũ của câu hỏi đáp, khôi phục cấu hình.

const call = (method: Parameters<typeof dashboardCall>[0], path: string, cookie: string, body?: Parameters<typeof dashboardCall>[3]) =>
  dashboardCall(method, `/api/v1/dashboard${path}`, cookie, body);

const admin = () => authCookie(fixture.adminUser.id, "ADMIN");
const doctor = () => authCookie(fixture.doctorOneUser.id, "DOCTOR");
const secondAdmin = async () => {
  const user = await prisma.user.create({ data: { fullName: "Quản trị thứ hai", email: `${randomUUID()}@example.test`, password: "x", role: "ADMIN" } });
  return authCookie(user.id, "ADMIN");
};
const publicQuestions = async () => (await http.request("/api/v1/faqs")).body.data.items as { question: string; answer: string }[];

const clean = async () => {
  await prisma.fAQ.deleteMany();
  await prisma.chatbotLog.deleteMany();
  await prisma.chatbotSession.deleteMany();
};
beforeEach(clean);
afterEach(clean);

test("câu hỏi đáp mới hoặc vừa sửa chỉ được dùng sau khi người khác duyệt", async () => {
  const [author, reviewer] = [await admin(), await secondAdmin()];
  const created = await call("POST", "/faqs", author, { question: "Có chỗ đậu xe không?", answer: "Bản một", isActive: true });
  assert.equal(created.status, 201);
  const { id, pending } = created.body.data;
  assert.equal(created.body.data.isActive, false);
  assert.equal((await publicQuestions()).length, 0);
  assert.equal((await call("PATCH", `/faqs/${id}`, author, { isActive: true })).status, 409);

  assert.equal((await call("POST", `/faqs/${id}/approve`, author, { submittedAt: pending.submittedAt })).body.code, "FAQ_SELF_APPROVAL");
  assert.equal((await call("POST", `/faqs/${id}/approve`, reviewer, { submittedAt: pending.submittedAt })).status, 200);
  assert.equal((await publicQuestions())[0].answer, "Bản một");

  // Sửa tiếp: web vẫn dùng bản cũ; người duyệt cầm bản cũ thì bị từ chối.
  const first = await call("PATCH", `/faqs/${id}`, author, { answer: "Bản hai" });
  assert.equal((await publicQuestions())[0].answer, "Bản một");
  await new Promise((resolve) => setTimeout(resolve, 5));
  const second = await call("PATCH", `/faqs/${id}`, author, { answer: "Bản hai sửa lại" });
  assert.equal((await call("POST", `/faqs/${id}/approve`, reviewer, { submittedAt: first.body.data.pending.submittedAt })).body.code, "FAQ_CHANGED");
  assert.equal((await call("POST", `/faqs/${id}/approve`, reviewer, { submittedAt: second.body.data.pending.submittedAt })).status, 200);
  assert.equal((await publicQuestions())[0].answer, "Bản hai sửa lại");

  // Dùng lại bản một: áp dụng ngay, lịch sử vẫn đủ các bản.
  const versions = (await call("GET", `/faqs/${id}/versions`, author)).body.data.items;
  assert.deepEqual(versions.map((item: any) => item.content.answer), ["Bản hai sửa lại", "Bản một"]);
  assert.equal((await call("POST", `/faqs/${id}/restore`, author, { versionId: versions[1].id })).status, 200);
  assert.equal((await publicQuestions())[0].answer, "Bản một");
  assert.equal((await call("GET", `/faqs/${id}/versions`, author)).body.data.items.length, 3);

  // Đã từng dùng thì không xóa hẳn, chỉ ngừng dùng rồi mở lại được.
  assert.equal((await call("DELETE", `/faqs/${id}`, author)).status, 409);
  assert.equal((await call("PATCH", `/faqs/${id}`, author, { isActive: false })).status, 200);
  assert.equal((await publicQuestions()).length, 0);
  assert.equal((await call("PATCH", `/faqs/${id}`, author, { isActive: true })).status, 200);
  assert.equal((await publicQuestions()).length, 1);
});

test("chỉ có một quản trị thì được tự duyệt và nhật ký ghi rõ; câu có từ trước vẫn quay về được bản đầu", async () => {
  const author = await admin();
  await prisma.user.updateMany({ where: { role: "ADMIN", id: { not: fixture.adminUser.id } }, data: { isActive: false } });
  const faq = await prisma.fAQ.create({ data: { question: "Giờ làm việc?", answer: "Bản có sẵn", keywords: [] } });
  const edited = await call("PATCH", `/faqs/${faq.id}`, author, { answer: "Bản mới" });
  assert.equal((await call("POST", `/faqs/${faq.id}/approve`, author, { submittedAt: edited.body.data.pending.submittedAt })).status, 200);
  const { items } = (await call("GET", `/faqs/${faq.id}/versions`, author)).body.data;
  assert.equal(items[0].selfApproved, true);
  assert.equal(items[1].content.answer, "Bản có sẵn");
  assert.equal(items[1].first, true);
});

test("câu về bệnh hoặc thuốc phải do bác sĩ duyệt, bỏ dấu chuyên môn cũng không lách được", async () => {
  const [author, reviewer, medic] = [await admin(), await secondAdmin(), await doctor()];
  const created = await call("POST", "/faqs", author, { question: "Sốt bao nhiêu độ thì đi khám?", answer: "Nháp", isMedical: true });
  const { id, pending } = created.body.data;
  assert.equal((await call("POST", `/faqs/${id}/approve`, reviewer, { submittedAt: pending.submittedAt })).status, 403);
  assert.equal((await call("GET", "/faqs/for-doctor", medic)).body.data.items.length, 1);

  const returned = await call("POST", `/faqs/${id}/return`, medic, { submittedAt: pending.submittedAt, reason: "Thiếu mốc cho trẻ nhỏ" });
  assert.equal(returned.body.data.pending.returned.reason, "Thiếu mốc cho trẻ nhỏ");
  assert.equal((await call("GET", "/faqs/for-doctor", medic)).body.data.items.length, 0);
  assert.equal((await call("POST", `/faqs/${id}/approve`, medic, { submittedAt: pending.submittedAt })).status, 409);

  const again = await call("PATCH", `/faqs/${id}`, author, { answer: "Nháp đã bổ sung" });
  assert.equal((await call("POST", `/faqs/${id}/approve`, medic, { submittedAt: again.body.data.pending.submittedAt })).status, 200);
  const sneaky = await call("PATCH", `/faqs/${id}`, author, { answer: "Tự sửa", isMedical: false });
  assert.equal((await call("POST", `/faqs/${id}/approve`, reviewer, { submittedAt: sneaky.body.data.pending.submittedAt })).status, 403);
  // Bác sĩ không duyệt thay câu không thuộc chuyên môn, và không soạn được.
  assert.equal((await call("POST", "/faqs", medic, { question: "a", answer: "b" })).status, 403);
});

test("câu chưa từng dùng thì bỏ được bản nháp", async () => {
  const author = await admin();
  const { id } = (await call("POST", "/faqs", author, { question: "Nháp", answer: "Nháp" })).body.data;
  assert.equal((await call("DELETE", `/faqs/${id}`, author)).status, 200);
  assert.equal(await prisma.fAQ.count(), 0);
});

test("câu cần xử lý: nêu nguyên nhân, tìm theo số điện thoại, xử lý một lần cho các câu giống nhau", async () => {
  const cookie = await admin();
  const patient = await prisma.user.create({ data: { fullName: "Người khám thử", phone: "0911999888", email: `${randomUUID()}@example.test`, password: "x", role: "PATIENT" } });
  const session = await prisma.chatbotSession.create({ data: { userId: patient.id, expiresAt: new Date(Date.now() - 1000) } });
  const base = { sessionId: session.id, response: "Kun chưa có thông tin", intent: "GENERAL_HOSPITAL_INFO" };
  const missing = await prisma.chatbotLog.create({ data: { ...base, userId: patient.id, message: "có chỗ đậu xe không", noInformation: true } });
  await prisma.chatbotLog.create({ data: { ...base, message: "Có chỗ đậu xe không", noInformation: true } });
  await prisma.chatbotLog.create({ data: { ...base, message: "giá khám", trace: { aiCalls: [{ purpose: "NLU", ok: false, ms: 5 }] } } });
  const disliked = await prisma.chatbotLog.create({ data: { ...base, message: "đổi lịch" } });
  await prisma.chatbotLog.create({ data: { ...base, message: "xin chào" } });

  const rated = await http.request("/api/v1/chatbot/feedback", {
    method: "POST",
    body: { sessionId: session.id, messageId: disliked.id, value: "NOT_HELPFUL", reason: "NOT_MY_INTENT" },
  });
  assert.equal(rated.status, 200);

  const todo = (await call("GET", "/chatbot/logs?view=todo", cookie)).body.data;
  assert.deepEqual(todo.items.map((item: any) => item.cause).sort(), ["AI_ERROR", "MISSING_INFO", "MISSING_INFO", "MISUNDERSTOOD"]);
  assert.equal(todo.items[0].trace, undefined);
  assert.deepEqual([todo.counts.todo, todo.counts.disliked, todo.counts.no_information, todo.counts.ai_error, todo.counts.all], [4, 1, 2, 1, 5]);
  assert.equal((await call("GET", "/chatbot/logs?search=0911999888", cookie)).body.data.items[0].id, missing.id);

  assert.equal((await call("PATCH", `/chatbot/logs/${missing.id}/resolution`, cookie, { resolution: "ANSWERED" })).body.data.count, 2);
  assert.equal((await call("PATCH", `/chatbot/logs/${disliked.id}/resolution`, cookie, { resolution: "RULE" })).body.data.count, 1);
  const after = (await call("GET", "/chatbot/logs?view=rule", cookie)).body.data;
  assert.deepEqual([after.counts.todo, after.counts.resolved, after.items.length], [1, 3, 1]);
  await call("PATCH", `/chatbot/logs/${disliked.id}/resolution`, cookie, { resolution: null });
  assert.equal((await call("GET", "/chatbot/logs?view=todo", cookie)).body.data.counts.todo, 2);

  // Phiên quá hạn không còn được ghi là đang mở.
  const detail = (await call("GET", `/chatbot/sessions/${session.id}`, cookie)).body.data;
  assert.equal(detail.isActive, false);
  assert.equal(detail.logs.length, 5);
});

test("người dùng bỏ lời chê thì câu không còn nằm trong nhóm bị chê", async () => {
  const cookie = await admin();
  const session = await prisma.chatbotSession.create({ data: { expiresAt: new Date(Date.now() + 60_000) } });
  const { id } = await prisma.chatbotLog.create({ data: { sessionId: session.id, message: "đổi lịch", response: "Kun trả lời" } });
  const rate = (value: string | null, reason?: string) => http.request("/api/v1/chatbot/feedback", { method: "POST", body: { sessionId: session.id, messageId: id, value, reason } });
  assert.equal((await rate("NOT_HELPFUL", "WRONG_INFO")).status, 200);
  assert.equal((await call("GET", "/chatbot/logs?view=disliked", cookie)).body.data.items.length, 1);
  assert.equal((await rate(null)).status, 200);
  assert.equal((await call("GET", "/chatbot/logs?view=todo", cookie)).body.data.items.length, 0);
  const saved = await prisma.chatbotLog.findUniqueOrThrow({ where: { id } });
  assert.deepEqual([saved.feedback, saved.feedbackReason, saved.feedbackAt], [null, null, null]);

  // Đổi từ chê sang khen thì được; đã khen thì giữ nguyên, bấm trùng không báo lỗi.
  assert.equal((await rate("NOT_HELPFUL")).status, 200);
  assert.deepEqual([(await rate("HELPFUL")).status, (await rate("HELPFUL")).status], [200, 200]);
  assert.deepEqual([(await rate(null)).status, (await rate("NOT_HELPFUL", "WRONG_INFO")).status], [409, 409]);
  const liked = await prisma.chatbotLog.findUniqueOrThrow({ where: { id } });
  assert.deepEqual([liked.feedback, liked.feedbackReason], ["HELPFUL", null]);
});

test("khôi phục cấu hình Kun về giá trị trước lần sửa gần nhất", async () => {
  const cookie = await admin();
  const before = (await call("GET", "/chatbot/settings", cookie)).body.data.value;
  await call("PATCH", "/chatbot/settings", cookie, { maxSuggestedActions: before.maxSuggestedActions === 6 ? 5 : 6, sessionExpiresDays: 20 });
  const undone = await call("POST", "/chatbot/settings/undo", cookie);
  assert.equal(undone.status, 200);
  assert.deepEqual(undone.body.data.value, before);
});
