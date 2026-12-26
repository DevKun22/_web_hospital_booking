import KnowledgeService from "../../src/services/chatbot/rag/knowledge.service.js";
import ChatbotContextService from "../../src/services/chatbot/chatbot.context.js";
import { assert, authCookie, beforeEach, dashboardCall, fixture, http, prisma, test } from "./support/context.js";

// Bài viết kiến thức sức khỏe: người viết lưu bản nháp → bác sĩ duyệt bằng tài khoản của mình → quản trị xuất bản.
// Môi trường test không có khóa AI nên chatbot trả nguyên văn đoạn khớp nhất (đường lùi), đủ để kiểm nguồn và lời nhắc.

for (const key of ["GEMINI_API_KEY"]) process.env[key] = "";

const LONG_BODY = [
  "## Ăn uống khi trời nắng nóng",
  "Khi trời nắng nóng, bạn nên uống đủ nước trong ngày, chia thành nhiều lần nhỏ thay vì uống một lần thật nhiều. Ưu tiên rau củ quả tươi, các món canh và trái cây giàu nước như dưa hấu, cam, bưởi.",
  "Hạn chế đồ chiên rán nhiều dầu mỡ, đồ uống có cồn và nước ngọt có ga vì dễ làm cơ thể mất nước và khó chịu.",
  "## Khi nào cần đi khám",
  "Nếu bạn có dấu hiệu mệt lả, chóng mặt kéo dài, buồn nôn, nhịp tim nhanh hoặc ngất trong khi trời nóng, hãy nghỉ ở nơi mát và đến cơ sở y tế gần nhất để được kiểm tra.",
].join("\n\n");

beforeEach(async () => {
  await prisma.chatKnowledgeChunk.deleteMany();
  await prisma.article.deleteMany();
  await prisma.fAQ.deleteMany();
  KnowledgeService.invalidate();
  ChatbotContextService.invalidate();
});

const ask = (message: string) => http.request("/api/v1/chatbot/message", { method: "POST", body: { message } });

const cookies = async () => ({
  admin: await authCookie(fixture.adminUser.id, "ADMIN"),
  doctor: await authCookie(fixture.doctorOneUser.id, "DOCTOR"),
  doctorTwo: await authCookie(fixture.doctorTwoUser.id, "DOCTOR"),
});

/** Duyệt đúng bản đang có, như bác sĩ vừa mở bài ra đọc. */
const review = async (id: string, cookie: string) => {
  const { updatedAt } = await prisma.article.findUniqueOrThrow({ where: { id }, select: { updatedAt: true } });
  return dashboardCall("POST", `/api/v1/dashboard/articles/${id}/review`, cookie, { updatedAt: updatedAt.toISOString() });
};

const createArticle = async (cookie: string, extra: Record<string, unknown> = {}) => {
  const created = await dashboardCall("POST", "/api/v1/dashboard/articles", cookie, {
    title: "Ăn uống khi trời nắng nóng",
    summary: "Gợi ý ăn uống và uống nước mùa nóng.",
    content: LONG_BODY,
    category: "Dinh dưỡng",
    departmentId: fixture.department.id,
    ...extra,
  });
  assert.equal(created.status, 201);
  return created.body.data as { id: string; slug: string; status: string; authorName: string };
};

test("luồng duyệt: bản nháp ẩn, chưa duyệt thì chưa xuất bản, bác sĩ duyệt bằng tài khoản rồi quản trị xuất bản", async () => {
  const { admin, doctor } = await cookies();
  const article = await createArticle(admin);
  assert.equal(article.status, "DRAFT");
  assert.equal(article.slug, "an-uong-khi-troi-nang-nong");
  assert.equal(article.authorName, "Phase 0 Admin");

  assert.equal((await http.request("/api/v1/articles/an-uong-khi-troi-nang-nong")).status, 404);

  // Chưa có bác sĩ duyệt.
  const early = await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/publish`, admin);
  assert.equal(early.status, 400);
  assert.match(early.body.message, /chưa được bác sĩ duyệt/);

  // Quản trị không phải người duyệt nội dung.
  assert.equal((await review(article.id, admin)).status, 403);

  const reviewed = await review(article.id, doctor);
  assert.equal(reviewed.status, 200);
  assert.equal(reviewed.body.data.reviewerName, "Doctor One");
  assert.ok(reviewed.body.data.reviewedAt);

  const published = await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/publish`, admin);
  assert.equal(published.status, 200);
  assert.equal(published.body.data.status, "PUBLISHED");

  const list = await http.request("/api/v1/articles");
  assert.equal(list.body.data.items.length, 1);
  assert.equal(list.body.data.items[0].content, undefined);
  assert.equal(list.body.data.items[0].reviewedById, undefined, "trang công khai không lộ mã tài khoản nhân sự");
  assert.equal(list.body.data.items[0].authorId, undefined);
  assert.deepEqual(list.body.data.categories, [{ name: "Dinh dưỡng", count: 1 }]);
  for (const query of ["ĂN UỐNG", "ăn uống"]) {
    const search = await http.request(`/api/v1/articles?q=${encodeURIComponent(query)}`);
    assert.equal(search.status, 200);
    assert.equal(search.body.data.items[0]?.id, article.id, "tìm kiếm không phân biệt hoa/thường");
  }
  const detail = await http.request("/api/v1/articles/an-uong-khi-troi-nang-nong");
  assert.equal(detail.body.data.reviewerName, "Doctor One");
  assert.match(detail.body.data.content, /uống đủ nước/);
});

test("người viết không tự duyệt bài của mình; bác sĩ khác duyệt được", async () => {
  const { doctor, doctorTwo } = await cookies();
  const article = await createArticle(doctor);
  const self = await review(article.id, doctor);
  assert.equal(self.status, 403);
  assert.match(self.body.message, /không tự duyệt/);
  assert.equal((await review(article.id, doctorTwo)).status, 200);
});

test("bác sĩ không xuất bản và không sửa bài đã xuất bản; sửa nội dung xóa dấu duyệt và đưa bài về bản nháp", async () => {
  const { admin, doctor } = await cookies();
  const article = await createArticle(admin);
  await review(article.id, doctor);
  assert.equal((await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/publish`, doctor)).status, 403);
  assert.equal((await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/publish`, admin)).status, 200);

  assert.equal((await dashboardCall("PATCH", `/api/v1/dashboard/articles/${article.id}`, doctor, { summary: "Sửa lén" })).status, 403);

  // Đổi phân loại không làm mất dấu duyệt (nội dung không đổi).
  const category = await dashboardCall("PATCH", `/api/v1/dashboard/articles/${article.id}`, admin, { category: "Phòng bệnh" });
  assert.equal(category.status, 200);
  assert.equal(category.body.data.status, "PUBLISHED");
  assert.ok(category.body.data.reviewedAt);

  // Sửa nội dung: bài về nháp, dấu duyệt bị xóa, biến mất khỏi website.
  const edited = await dashboardCall("PATCH", `/api/v1/dashboard/articles/${article.id}`, admin, { content: `${LONG_BODY}\n\nThêm một đoạn mới.` });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.data.status, "DRAFT");
  assert.equal(edited.body.data.reviewedAt, null);
  assert.equal(edited.body.data.reviewerName, null);
  assert.equal((await http.request("/api/v1/articles/an-uong-khi-troi-nang-nong")).status, 404);
  assert.equal((await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/publish`, admin)).status, 400);
});

test("đường dẫn đổi được khi còn nháp và khóa sau lần xuất bản đầu, kể cả khi gỡ rồi xuất bản lại", async () => {
  const { admin, doctor } = await cookies();
  const article = await createArticle(admin);
  const renamed = await dashboardCall("PATCH", `/api/v1/dashboard/articles/${article.id}`, admin, { slug: "nang-nong-an-uong" });
  assert.equal(renamed.body.data.slug, "nang-nong-an-uong");

  await review(article.id, doctor);
  await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/publish`, admin);
  const locked = await dashboardCall("PATCH", `/api/v1/dashboard/articles/${article.id}`, admin, { slug: "doi-lai" });
  assert.equal(locked.status, 400);
  assert.match(locked.body.message, /không đổi được/);

  await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/unpublish`, admin);
  assert.equal((await dashboardCall("PATCH", `/api/v1/dashboard/articles/${article.id}`, admin, { slug: "doi-lai" })).status, 400);
  // Gỡ không làm mất dấu duyệt nên xuất bản lại được ngay.
  assert.equal((await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/publish`, admin)).status, 200);
});

test("danh sách quản trị lọc theo giai đoạn: chờ duyệt, đã duyệt chờ xuất bản, đã xuất bản", async () => {
  const { admin, doctor } = await cookies();
  const pending = await createArticle(admin, { title: "Bài chờ duyệt" });
  const ready = await createArticle(admin, { title: "Bài đã duyệt" });
  const live = await createArticle(admin, { title: "Bài đã xuất bản" });
  await review(ready.id, doctor);
  await review(live.id, doctor);
  await dashboardCall("POST", `/api/v1/dashboard/articles/${live.id}/publish`, admin);

  const idsFor = async (stage: string) =>
    ((await dashboardCall("GET", `/api/v1/dashboard/articles?stage=${stage}`, admin)).body.data.items as { id: string }[]).map((item) => item.id);
  assert.deepEqual(await idsFor("PENDING_REVIEW"), [pending.id]);
  assert.deepEqual(await idsFor("READY"), [ready.id]);
  assert.deepEqual(await idsFor("PUBLISHED"), [live.id]);
});

test("bài đã xuất bản thành nguồn tri thức: chatbot trả lời kèm liên kết tới đúng mục và lời nhắc tham khảo", async () => {
  const { admin, doctor } = await cookies();
  const article = await createArticle(admin);
  await review(article.id, doctor);
  await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/publish`, admin);

  const sync = await dashboardCall("POST", "/api/v1/dashboard/chatbot/knowledge/sync", admin);
  assert.equal(sync.status, 200);
  const articleStats = sync.body.data.stats.byType.ARTICLE;
  assert.equal(articleStats.sources, 1, "một bài là một nguồn");
  assert.ok(articleStats.chunks >= 2, "mỗi mục của bài là một đoạn tri thức");

  const answer = await ask("khi nào cần đi khám nếu mệt lả chóng mặt trời nóng");
  assert.equal(answer.status, 200);
  const sources = answer.body.data.sources as { type: string; url: string }[];
  assert.equal(sources[0].type, "ARTICLE");
  assert.equal(sources[0].url, "/kien-thuc/an-uong-khi-troi-nang-nong#khi-nao-can-di-kham");
  assert.match(answer.body.data.reply, /không thay thế tư vấn của bác sĩ/);

  // Gỡ bài: tri thức cũng biến mất sau lần đồng bộ kế tiếp.
  await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/unpublish`, admin);
  await dashboardCall("POST", "/api/v1/dashboard/chatbot/knowledge/sync", admin);
  const after = await ask("khi nào cần đi khám nếu mệt lả chóng mặt trời nóng");
  assert.notEqual(after.body.data.sources?.[0]?.type, "ARTICLE");
});

test("hỏi lại đúng câu chưa có thông tin thì Kun không lặp y nguyên mà đưa người dùng tới nhân viên", async () => {
  await prisma.fAQ.create({ data: { question: "Giờ làm việc của bệnh viện?", answer: "Từ 7 giờ đến 17 giờ.", keywords: [] } });
  const first = await ask("hôm nay thời tiết thế nào");
  const second = await http.request("/api/v1/chatbot/message", { method: "POST", body: { sessionId: first.body.data.sessionId, message: "hôm nay thời tiết thế nào" } });
  assert.equal(second.status, 200);
  assert.notEqual(second.body.data.reply, first.body.data.reply);
  assert.equal(second.body.data.suggestedActions[0].type, "CONTACT_STAFF");
});

test("câu hỏi nối tiếp ngắn vẫn hiểu chủ đề của câu trước và dẫn tới đúng bài viết", async () => {
  const { admin, doctor } = await cookies();
  const article = await createArticle(admin);
  await review(article.id, doctor);
  await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/publish`, admin);
  await dashboardCall("POST", "/api/v1/dashboard/chatbot/knowledge/sync", admin);

  const first = await ask("ăn uống thế nào khi trời nắng nóng");
  assert.equal(first.body.data.sources[0].type, "ARTICLE");
  const next = await http.request("/api/v1/chatbot/message", { method: "POST", body: { sessionId: first.body.data.sessionId, message: "khi nào cần đi khám" } });
  assert.equal(next.status, 200);
  assert.equal(next.body.data.sources[0].url, "/kien-thuc/an-uong-khi-troi-nang-nong#khi-nao-can-di-kham");
});

const makeAsset = (publicId: string) =>
  prisma.mediaAsset.create({ data: { url: `https://cdn.example.test/${publicId}.jpg`, publicId, folder: "articles", mimeType: "image/jpeg" } });

test("ảnh bìa: gắn khi tạo, đổi và gỡ không xóa dấu duyệt, hiện ở trang công khai, ảnh đã dùng thì không gắn cho bài khác", async () => {
  const { admin, doctor } = await cookies();
  const first = await makeAsset("cover-a");
  const second = await makeAsset("cover-b");

  const article = await createArticle(admin, { imageAssetId: first.id });
  const detail = await dashboardCall("GET", `/api/v1/dashboard/articles/${article.id}`, admin);
  assert.equal(detail.body.data.coverImage, first.url);
  const attached = await prisma.mediaAsset.findUniqueOrThrow({ where: { id: first.id } });
  assert.equal(attached.isUsed, true);
  assert.equal(attached.ownerType, "ARTICLE");
  assert.equal(attached.ownerId, article.id);

  // Ảnh đã gắn cho bài này không gắn được cho bài khác.
  const other = await dashboardCall("POST", "/api/v1/dashboard/articles", admin, { title: "Bài khác", content: LONG_BODY, imageAssetId: first.id });
  assert.equal(other.status, 409);
  // Mã ảnh sai định dạng bị từ chối.
  const invalid = await dashboardCall("POST", "/api/v1/dashboard/articles", admin, { title: "Bài sai ảnh", content: LONG_BODY, imageAssetId: "khong-phai-uuid" });
  assert.equal(invalid.status, 400);

  assert.equal((await review(article.id, doctor)).status, 200);

  // Đổi ảnh: ảnh cũ được giải phóng và dấu duyệt vẫn còn (ảnh bìa không phải nội dung chuyên môn).
  const changed = await dashboardCall("PATCH", `/api/v1/dashboard/articles/${article.id}`, admin, { imageAssetId: second.id });
  assert.equal(changed.status, 200);
  assert.equal(changed.body.data.coverImage, second.url);
  assert.ok(changed.body.data.reviewedAt, "đổi ảnh bìa không được xóa dấu duyệt");
  assert.equal((await prisma.mediaAsset.findUniqueOrThrow({ where: { id: first.id } })).isUsed, false);

  assert.equal((await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/publish`, admin)).status, 200);
  const list = await http.request("/api/v1/articles");
  assert.equal(list.body.data.items[0].coverImage, second.url);
  const publicDetail = await http.request(`/api/v1/articles/${article.slug}`);
  assert.equal(publicDetail.body.data.coverImage, second.url);

  // Gỡ ảnh.
  const removed = await dashboardCall("PATCH", `/api/v1/dashboard/articles/${article.id}`, admin, { imageAssetId: null });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.data.coverImage, null);
  assert.equal((await prisma.mediaAsset.findUniqueOrThrow({ where: { id: second.id } })).isUsed, false);
});

test("ảnh trong nội dung: bắt buộc mô tả, chỉ ảnh của kho, được giữ khi đổi ảnh bìa và trả về kho khi gỡ", async () => {
  const { admin } = await cookies();
  const cover = await makeAsset("inline-cover");
  const inside = await makeAsset("inline-body");
  const article = await createArticle(admin, { imageAssetId: cover.id });
  const patch = (body: Record<string, unknown>) => dashboardCall("PATCH", `/api/v1/dashboard/articles/${article.id}`, admin, body);
  const used = async (id: string) => (await prisma.mediaAsset.findUniqueOrThrow({ where: { id } })).isUsed;
  const text = "Nội dung bài viết thử nghiệm đủ dài.";

  assert.equal((await patch({ content: `${text}\n\n![](${inside.url})` })).body.code, "ARTICLE_IMAGE_ALT_REQUIRED");
  assert.equal((await patch({ content: `${text}\n\n![Ảnh lạ](https://example.test/x.jpg)` })).body.code, "ARTICLE_IMAGE_UNKNOWN");

  const saved = await patch({ content: `${text}\n\n![Hình minh họa](${inside.url})` });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(await used(inside.id), true);

  assert.equal((await patch({ imageAssetId: null })).status, 200);
  assert.equal(await used(cover.id), false);
  assert.equal(await used(inside.id), true);

  assert.equal((await patch({ content: text })).status, 200);
  assert.equal(await used(inside.id), false);
});

test("trang chủ: số bài viết và khối hiện hay ẩn theo cấu hình quản trị, web và app dùng chung", async () => {
  const { admin } = await cookies();
  await prisma.article.createMany({
    data: Array.from({ length: 6 }, (_, index) => ({
      slug: `bai-${index}`, title: `Bài ${index}`, summary: "Tóm tắt", content: LONG_BODY, status: "PUBLISHED" as const,
      authorId: fixture.adminUser.id, authorName: "Quản trị", publishedAt: new Date(Date.UTC(2026, 0, index + 1)),
    })),
  });
  const home = async () => (await http.request("/api/v1/articles?placement=home&limit=1")).body.data.items.map((item: { slug: string }) => item.slug);
  const save = async (sections: object) => assert.equal((await dashboardCall("PATCH", "/api/v1/dashboard/homepage-config", admin, { sections })).status, 200);

  // Lần chạy trước có thể để lại cấu hình trong cơ sở dữ liệu thử.
  await save({ articles: { enabled: true, limit: 4 }, doctors: { enabled: true } });
  assert.deepEqual(await home(), ["bai-5", "bai-4", "bai-3", "bai-2"]);
  await save({ articles: { limit: 2 } });
  assert.deepEqual(await home(), ["bai-5", "bai-4"]);
  await save({ articles: { enabled: false }, doctors: { enabled: false } });
  assert.deepEqual(await home(), []);
  const featured = (await http.request("/api/v1/public/bootstrap?view=featured")).body.data;
  assert.deepEqual([featured.doctors.length, featured.departments.length > 0], [0, true]);
  // Danh sách bài viết đầy đủ không bị ảnh hưởng.
  assert.equal((await http.request("/api/v1/articles")).body.data.items.length, 6);
});

test("số mục mỗi lần hiện do quản trị đặt áp dụng cho mọi danh sách công khai", async () => {
  const { admin } = await cookies();
  const save = (listPageSize: number) => dashboardCall("PATCH", "/api/v1/dashboard/homepage-config", admin, { listPageSize });
  const read = async (path: string) => (await http.request(`/api/v1/${path}`)).body.data;
  try {
    assert.equal((await save(5)).status, 200);
    for (const name of ["doctors", "departments", "packages"]) {
      assert.equal((await read(`${name}/catalog`)).pagination.limit, 5, name);
      assert.equal((await read(`${name}/catalog?limit=3`)).pagination.limit, 3, `${name} nói rõ số mục thì theo số đó`);
    }
    assert.equal((await read("public/presentation-policy")).listPageSize, 5);
    assert.equal((await read("public/bootstrap?view=catalog")).listPageSize, 5);

    // Lưu phần khác của trang chủ không làm mất số đã đặt.
    await dashboardCall("PATCH", "/api/v1/dashboard/homepage-config", admin, { sections: { articles: { limit: 4 } } });
    assert.equal((await read("public/presentation-policy")).listPageSize, 5);
    for (const wrong of [3, 21, 6.5]) assert.equal((await save(wrong)).status, 400, String(wrong));
  } finally {
    await save(8);
  }
});

test("bài bị sửa sau khi bác sĩ mở đọc thì không duyệt được bản chưa đọc", async () => {
  const { admin, doctor } = await cookies();
  const article = await createArticle(admin);
  const path = `/api/v1/dashboard/articles/${article.id}`;
  const seen = (await dashboardCall("GET", path, doctor)).body.data.updatedAt as string;
  assert.equal((await dashboardCall("PATCH", path, admin, { content: `${LONG_BODY}\n\nĐoạn bác sĩ chưa đọc.` })).status, 200);

  const stale = await dashboardCall("POST", `${path}/review`, doctor, { updatedAt: seen });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.code, "ARTICLE_CHANGED");
  assert.equal((await prisma.article.findUniqueOrThrow({ where: { id: article.id } })).reviewedAt, null);
  assert.equal((await dashboardCall("POST", `${path}/review`, doctor)).status, 400, "không nói đang đọc bản nào thì không duyệt được");

  assert.equal((await review(article.id, doctor)).status, 200);
});

test("bài bị sửa đúng lúc xuất bản thì không lên website và không vào kho tri thức", async (t) => {
  const { admin, doctor } = await cookies();
  const article = await createArticle(admin);
  assert.equal((await review(article.id, doctor)).status, 200);
  const delegate = prisma.article;
  const original = delegate.updateMany;
  t.after(() => { delegate.updateMany = original; });
  // Người viết lưu bản mới ngay sau khi máy chủ kiểm dấu duyệt, trước khi ghi trạng thái xuất bản.
  delegate.updateMany = (async (args: Parameters<typeof original>[0]) => {
    delegate.updateMany = original;
    await prisma.article.update({ where: { id: article.id }, data: { content: `${LONG_BODY}\n\nChưa duyệt.`, reviewedAt: null, reviewerName: null, reviewedById: null } });
    return original.call(delegate, args);
  }) as unknown as typeof original;

  const published = await dashboardCall("POST", `/api/v1/dashboard/articles/${article.id}/publish`, admin);
  assert.equal(published.status, 409);
  assert.equal((await prisma.article.findUniqueOrThrow({ where: { id: article.id } })).status, "DRAFT");
  await KnowledgeService.sync();
  assert.equal(await prisma.chatKnowledgeChunk.count({ where: { sourceType: "ARTICLE" } }), 0);
});
