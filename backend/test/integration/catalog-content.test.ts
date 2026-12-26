import KnowledgeService from "../../src/services/chatbot/rag/knowledge.service.js";
import { assert, authCookie, dashboardHeaders, fixture, http, prisma, test } from "./support/context.js";

// Nội dung công khai của chuyên khoa, gói khám, bác sĩ: lưu theo cấu trúc, bác sĩ soạn rồi quản trị duyệt mới hiện.

const admin = async () => dashboardHeaders(await authCookie(fixture.adminUser.id, "ADMIN"));
const doctor = async () => dashboardHeaders(await authCookie(fixture.doctorOneUser.id, "DOCTOR"));

test("gói công khai mở bằng slug hoặc UUID và gói ẩn vẫn bị chặn", async () => {
  const item = await prisma.package.create({ data: { name: "Gói xác minh đường dẫn", slug: "goi-xac-minh-duong-dan", basePrice: 150000, items: { create: [{ name: "Khám", included: true }] } } });
  for (const identifier of [item.slug, item.id]) {
    const response = await http.request(`/api/v1/packages/${identifier}`);
    assert.equal(response.status, 200);
    assert.equal(response.body.data.id, item.id);
  }
  await prisma.package.update({ where: { id: item.id }, data: { isActive: false } });
  assert.equal((await http.request(`/api/v1/packages/${item.id}`)).status, 404);
  assert.equal((await http.request("/api/v1/packages/slug-khong-ton-tai")).status, 404);
});

const draft = {
  bio: "Tiểu sử do bác sĩ soạn",
  motto: "Tận tâm trong từng buổi khám",
  careerTimeline: [{ period: "2010-2015", place: "Bệnh viện A", role: "Bác sĩ điều trị" }],
  memberships: ["Hội Tim mạch"],
  expertise: ["Siêu âm tim", "Tăng huyết áp"],
};

test("department sections are saved with an update time and shown on the public page", async () => {
  const headers = await admin();
  const sections = [
    { title: "Tổng quan", body: "Khám và điều trị bệnh lý chuyên khoa." },
    { title: "Thiết bị", body: "Máy siêu âm, điện tim." },
  ];
  const saved = await http.request(`/api/v1/dashboard/departments/${fixture.department.id}`, {
    method: "PATCH",
    headers,
    body: { sections, contentReviewerName: "PGS.TS Nguyễn Văn A" },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));

  const publicPage = await http.request(`/api/v1/departments/${fixture.department.slug}`);
  assert.equal(publicPage.status, 200, JSON.stringify(publicPage.body));
  assert.deepEqual(publicPage.body.data.sections, sections);
  assert.equal(publicPage.body.data.contentReviewerName, "PGS.TS Nguyễn Văn A");
  assert.ok(publicPage.body.data.contentUpdatedAt);

  // Quá nhiều mục hoặc mục rỗng bị từ chối, nội dung cũ giữ nguyên.
  const tooMany = await http.request(`/api/v1/dashboard/departments/${fixture.department.id}`, {
    method: "PATCH",
    headers,
    body: { sections: Array.from({ length: 9 }, (_, index) => ({ title: `Mục ${index}`, body: "x" })) },
  });
  assert.equal(tooMany.status, 400);
  const empty = await http.request(`/api/v1/dashboard/departments/${fixture.department.id}`, {
    method: "PATCH",
    headers,
    body: { sections: [{ title: "", body: "x" }] },
  });
  assert.equal(empty.status, 400);
});

test("package audience, result time and FAQ are saved and public", async () => {
  const headers = await admin();
  const created = await prisma.package.create({
    data: {
      name: "Gói kiểm thử nội dung",
      slug: "goi-kiem-thu-noi-dung",
      basePrice: 500000,
      items: { create: [{ name: "Xét nghiệm máu", included: true }] },
    },
  });
  const saved = await http.request(`/api/v1/dashboard/packages/${created.id}`, {
    method: "PATCH",
    headers,
    body: {
      audience: ["Người trên 40 tuổi"],
      resultTime: "Trong ngày",
      faq: [{ question: "Có cần nhịn ăn không?", answer: "Nên nhịn ăn 8 giờ." }],
    },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));

  const publicPage = await http.request(`/api/v1/packages/${created.slug}`);
  assert.equal(publicPage.status, 200, JSON.stringify(publicPage.body));
  assert.deepEqual(publicPage.body.data.audience, ["Người trên 40 tuổi"]);
  assert.equal(publicPage.body.data.resultTime, "Trong ngày");
  assert.equal(publicPage.body.data.faq[0].question, "Có cần nhịn ăn không?");

  const tooLong = await http.request(`/api/v1/dashboard/packages/${created.id}`, {
    method: "PATCH",
    headers,
    body: { faq: Array.from({ length: 11 }, () => ({ question: "q", answer: "a" })) },
  });
  assert.equal(tooLong.status, 400);
});

test("a doctor's own profile text stays a draft until an administrator approves it", async () => {
  const doctorHeaders = await doctor();
  const adminHeaders = await admin();
  const publicDoctor = () => http.request(`/api/v1/doctors/${fixture.doctorOne.id}`);

  const sent = await http.request("/api/v1/dashboard/doctors/me/profile", { method: "PUT", headers: doctorHeaders, body: draft });
  assert.equal(sent.status, 200, JSON.stringify(sent.body));

  // Bản nháp chưa hiện công khai.
  const before = await publicDoctor();
  assert.equal(before.status, 200);
  assert.equal(before.body.data.motto ?? null, null);
  assert.notEqual(before.body.data.bio, draft.bio);

  const mine = await http.request("/api/v1/dashboard/doctors/me/profile", { headers: doctorHeaders });
  assert.equal(mine.body.data.profileDraft.motto, draft.motto);
  const pending = await http.request("/api/v1/dashboard/doctors/profile-reviews", { headers: adminHeaders });
  assert.equal(pending.status, 200);
  assert.deepEqual(pending.body.data.map((item: { id: string }) => item.id), [fixture.doctorOne.id]);

  const approved = await http.request(`/api/v1/dashboard/doctors/${fixture.doctorOne.id}/profile/approve`, { method: "POST", headers: adminHeaders });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));

  const after = await publicDoctor();
  assert.equal(after.body.data.motto, draft.motto);
  assert.equal(after.body.data.bio, draft.bio);
  assert.deepEqual(after.body.data.expertise, draft.expertise);
  assert.deepEqual(after.body.data.careerTimeline, draft.careerTimeline);
  assert.equal(after.body.data.profileReviewerName, fixture.adminUser.fullName);
  assert.ok(after.body.data.profileUpdatedAt);
  const afterMine = await http.request("/api/v1/dashboard/doctors/me/profile", { headers: doctorHeaders });
  assert.equal(afterMine.body.data.profileDraft, null);

  // Không còn bản nháp thì duyệt hay từ chối đều báo rõ.
  const again = await http.request(`/api/v1/dashboard/doctors/${fixture.doctorOne.id}/profile/approve`, { method: "POST", headers: adminHeaders });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, "NO_PENDING_DRAFT");
});

test("rejecting or discarding a draft leaves the published profile untouched", async () => {
  const doctorHeaders = await doctor();
  const adminHeaders = await admin();
  const body = { motto: "Bản nháp bị từ chối" };

  await http.request("/api/v1/dashboard/doctors/me/profile", { method: "PUT", headers: doctorHeaders, body });
  const rejected = await http.request(`/api/v1/dashboard/doctors/${fixture.doctorOne.id}/profile/reject`, { method: "POST", headers: adminHeaders });
  assert.equal(rejected.status, 200);
  assert.equal((await prisma.doctorProfile.findUniqueOrThrow({ where: { id: fixture.doctorOne.id } })).motto, null);

  await http.request("/api/v1/dashboard/doctors/me/profile", { method: "PUT", headers: doctorHeaders, body });
  const discarded = await http.request("/api/v1/dashboard/doctors/me/profile", { method: "DELETE", headers: doctorHeaders });
  assert.equal(discarded.status, 200);
  const stored = await prisma.doctorProfile.findUniqueOrThrow({ where: { id: fixture.doctorOne.id } });
  assert.equal(stored.profileDraft, null);
  assert.equal(stored.profileDraftAt, null);
});

test("doctors can only draft their own text fields, and only reviewers can publish", async () => {
  const doctorHeaders = await doctor();
  const adminHeaders = await admin();

  // Phí khám, chuyên khoa, học hàm học vị do quản trị giữ: bản nháp của bác sĩ không nhận các trường đó.
  const overreach = await http.request("/api/v1/dashboard/doctors/me/profile", {
    method: "PUT",
    headers: doctorHeaders,
    body: { motto: "x", consultationFee: 1 },
  });
  assert.equal(overreach.status, 400);
  const empty = await http.request("/api/v1/dashboard/doctors/me/profile", { method: "PUT", headers: doctorHeaders, body: {} });
  assert.equal(empty.status, 400);

  // Quản trị không có quyền soạn bản nháp thay bác sĩ; bác sĩ không có quyền duyệt.
  const adminDraft = await http.request("/api/v1/dashboard/doctors/me/profile", { method: "PUT", headers: adminHeaders, body: { motto: "x" } });
  assert.equal(adminDraft.status, 403);
  await http.request("/api/v1/dashboard/doctors/me/profile", { method: "PUT", headers: doctorHeaders, body: { motto: "Tự duyệt" } });
  const selfApprove = await http.request(`/api/v1/dashboard/doctors/${fixture.doctorOne.id}/profile/approve`, { method: "POST", headers: doctorHeaders });
  assert.equal(selfApprove.status, 403);
  assert.equal((await prisma.doctorProfile.findUniqueOrThrow({ where: { id: fixture.doctorOne.id } })).motto, null);
});

test("an administrator editing the profile publishes immediately under their own name", async () => {
  const adminHeaders = await admin();
  const saved = await http.request(`/api/v1/dashboard/doctors/${fixture.doctorOne.id}`, {
    method: "PATCH",
    headers: adminHeaders,
    body: { motto: "Quản trị cập nhật", expertise: ["Nội tổng quát"] },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const publicDoctor = await http.request(`/api/v1/doctors/${fixture.doctorOne.id}`);
  assert.equal(publicDoctor.body.data.motto, "Quản trị cập nhật");
  assert.equal(publicDoctor.body.data.profileReviewerName, fixture.adminUser.fullName);
});

test("saving unchanged intro content does not move the 'updated on' date", async () => {
  const headers = await admin();
  const sections = [{ title: "Tổng quan", body: "Nội dung ổn định." }];
  const saveDepartment = () =>
    http.request(`/api/v1/dashboard/departments/${fixture.department.id}`, { method: "PATCH", headers, body: { sections } });
  const departmentDate = async () => (await prisma.department.findUniqueOrThrow({ where: { id: fixture.department.id } })).contentUpdatedAt;

  assert.equal((await saveDepartment()).status, 200);
  const first = await departmentDate();
  assert.ok(first);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal((await saveDepartment()).status, 200);
  assert.equal((await departmentDate())?.getTime(), first.getTime(), "same sections must keep the date");
  await http.request(`/api/v1/dashboard/departments/${fixture.department.id}`, { method: "PATCH", headers, body: { sections: [{ title: "Tổng quan", body: "Đã sửa." }] } });
  assert.ok((await departmentDate())!.getTime() > first.getTime(), "changed sections move the date");

  // Bác sĩ: biểu mẫu quản trị gửi cả bộ khi đổi phí khám, ngày cập nhật phần giới thiệu không được đổi theo.
  const body = { motto: "Giữ nguyên", expertise: ["Nội tổng quát"] };
  const saveDoctor = (extra: Record<string, unknown> = {}) =>
    http.request(`/api/v1/dashboard/doctors/${fixture.doctorOne.id}`, { method: "PATCH", headers, body: { ...body, ...extra } });
  const doctorDate = async () => (await prisma.doctorProfile.findUniqueOrThrow({ where: { id: fixture.doctorOne.id } })).profileUpdatedAt;
  assert.equal((await saveDoctor()).status, 200);
  const doctorFirst = await doctorDate();
  assert.ok(doctorFirst);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal((await saveDoctor({ consultationFee: 123000 })).status, 200);
  assert.equal((await doctorDate())?.getTime(), doctorFirst.getTime(), "fee-only change keeps the intro date");
  assert.equal((await saveDoctor({ motto: "Đã đổi" })).status, 200);
  assert.ok((await doctorDate())!.getTime() > doctorFirst.getTime());
});

const waitForChunk = async (where: { sourceType: "DEPARTMENT" | "DOCTOR"; sourceId: string }, timeoutMs = 6000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const chunk = await prisma.chatKnowledgeChunk.findFirst({ where });
    if (chunk) return chunk;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return null;
};

test("editing intro content reaches the chatbot knowledge base without a manual sync", async () => {
  process.env.KNOWLEDGE_SYNC_DELAY_MS = "20";
  try {
    const headers = await admin();
    const saved = await http.request(`/api/v1/dashboard/departments/${fixture.department.id}`, {
      method: "PATCH",
      headers,
      body: { sections: [{ title: "Tổng quan", body: "Nội dung riêng để kiểm tra kho tri thức." }] },
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const departmentChunk = await waitForChunk({ sourceType: "DEPARTMENT", sourceId: `${fixture.department.id}#0` });
    assert.ok(departmentChunk, "department section becomes a knowledge chunk");
    assert.match(departmentChunk.content, /Nội dung riêng để kiểm tra kho tri thức/);

    // Duyệt hồ sơ bác sĩ cũng nạp lại.
    await http.request("/api/v1/dashboard/doctors/me/profile", { method: "PUT", headers: await doctor(), body: { motto: "Tâm niệm kiểm tra tri thức" } });
    const approved = await http.request(`/api/v1/dashboard/doctors/${fixture.doctorOne.id}/profile/approve`, { method: "POST", headers });
    assert.equal(approved.status, 200);
    const deadline = Date.now() + 6000;
    let doctorChunk = await prisma.chatKnowledgeChunk.findFirst({ where: { sourceType: "DOCTOR", sourceId: fixture.doctorOne.id } });
    while (!doctorChunk?.content.includes("Tâm niệm kiểm tra tri thức") && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      doctorChunk = await prisma.chatKnowledgeChunk.findFirst({ where: { sourceType: "DOCTOR", sourceId: fixture.doctorOne.id } });
    }
    assert.match(doctorChunk?.content ?? "", /Tâm niệm kiểm tra tri thức/);
  } finally {
    delete process.env.KNOWLEDGE_SYNC_DELAY_MS;
  }
});

test("sửa nội dung đúng lúc kho tri thức đang nạp: bản mới vẫn vào kho ngay ở lượt kế tiếp", async (t) => {
  const delegate = prisma.chatKnowledgeChunk;
  const original = delegate.findMany;
  t.after(() => { delegate.findMany = original; });
  let reached = () => {};
  let resume = () => {};
  const paused = new Promise<void>((resolve) => { reached = resolve; });
  const gate = new Promise<void>((resolve) => { resume = resolve; });
  // Dừng lượt đầu ngay sau khi nó đã đọc xong dữ liệu nguồn.
  delegate.findMany = (async (args: Parameters<typeof original>[0]) => {
    delegate.findMany = original;
    reached();
    await gate;
    return original.call(delegate, args);
  }) as unknown as typeof original;

  const first = KnowledgeService.sync();
  await paused;
  await prisma.doctorProfile.update({ where: { id: fixture.doctorOne.id }, data: { motto: "Tâm niệm sửa giữa chừng" } });
  const second = KnowledgeService.sync();
  assert.equal(KnowledgeService.sync(), second);
  resume();
  await Promise.all([first, second]);
  const chunk = await prisma.chatKnowledgeChunk.findFirst({ where: { sourceType: "DOCTOR", sourceId: fixture.doctorOne.id } });
  assert.match(chunk?.content ?? "", /Tâm niệm sửa giữa chừng/);
});

test("khóa tài khoản bác sĩ thì chatbot thôi giới thiệu bác sĩ đó mà không phải chờ lượt nạp định kỳ", async () => {
  process.env.KNOWLEDGE_SYNC_DELAY_MS = "20";
  try {
    const headers = await admin();
    const where = { sourceType: "DOCTOR" as const, sourceId: fixture.doctorOne.id };
    await KnowledgeService.sync();
    assert.ok(await prisma.chatKnowledgeChunk.findFirst({ where }));
    const locked = await http.request(`/api/v1/dashboard/users/${fixture.doctorOneUser.id}/status`, { method: "PATCH", headers, body: { isActive: false } });
    assert.equal(locked.status, 200, JSON.stringify(locked.body));
    const deadline = Date.now() + 6000;
    while ((await prisma.chatKnowledgeChunk.findFirst({ where })) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(await prisma.chatKnowledgeChunk.findFirst({ where }), null);
  } finally {
    delete process.env.KNOWLEDGE_SYNC_DELAY_MS;
  }
});

test("đổi cơ sở khám hoặc lịch làm việc thì lên lịch nạp lại kho; thao tác lỗi thì không", async (t) => {
  const original = KnowledgeService.scheduleSync;
  let calls = 0;
  KnowledgeService.scheduleSync = () => { calls += 1; };
  // Bảng cơ sở khám không được dọn giữa các tệp: trả lại như trước để không thành địa chỉ trong kho tri thức của ca sau.
  const facilityIds = (await prisma.facility.findMany({ select: { id: true } })).map((item) => item.id);
  t.after(async () => {
    KnowledgeService.scheduleSync = original;
    const added = { facility: { id: { notIn: facilityIds } } };
    await prisma.doctorTimeSlot.deleteMany({ where: added });
    await prisma.doctorSchedule.deleteMany({ where: added });
    await prisma.facility.deleteMany({ where: added.facility });
  });
  const headers = await admin();
  const post = (path: string, body: Record<string, unknown>) => http.request(`/api/v1/dashboard/${path}`, { method: "POST", headers, body });

  assert.equal((await post("facilities", { name: "x" })).status, 400);
  assert.equal(calls, 0);
  assert.equal((await post("facilities", { name: "Cơ sở mới", address: "Số 1, đường Thử" })).status, 201);
  assert.equal(calls, 1);
  const schedule = await post("doctor-schedules", { doctorId: fixture.doctorOne.id, dayOfWeek: 0, startTime: "18:00", endTime: "19:00", slotDuration: 30 });
  assert.equal(schedule.status, 201, JSON.stringify(schedule.body));
  assert.equal(calls, 2);
});
