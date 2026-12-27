import { assert, http, prisma, test } from "./support/context.js";
import PublicSearchService from "../../src/services/search/search.service.js";

// Tìm kiếm công khai bằng full-text Postgres trên view vật chất SearchDocument: khớp không dấu, tiền tố, nhiều trường,
// gõ sai (trigram) và làm mới sau khi nội dung đổi.
type Item = { id: string; type: string; title: string; departmentName?: string | null; price?: number | null; url: string };

const search = async (q: string, type = "all") => {
  const response = await http.request("/api/v1/search?q=" + encodeURIComponent(q) + "&type=" + type);
  assert.equal(response.status, 200);
  return response.body.data.items as Item[];
};

const seedCatalog = async () => {
  // Hai bảng này không nằm trong phần dọn chung giữa các ca.
  await prisma.fAQ.deleteMany();
  await prisma.article.deleteMany();
  const heart = await prisma.department.create({
    data: { name: "Tim mạch", slug: "tim-mach", description: "Khám các bệnh lý tim và mạch máu", symptomKeywords: ["đau ngực", "hồi hộp"] },
  });
  const skin = await prisma.department.create({ data: { name: "Da liễu", slug: "da-lieu" } });
  const doctorUser = await prisma.user.create({
    data: { fullName: "Nguyễn Minh Hùng", email: "hung.search@example.test", phone: "0901000111", role: "DOCTOR", isEmailVerified: true },
  });
  const doctor = await prisma.doctorProfile.create({
    data: {
      slug: "nguyen-minh-hung",
      userId: doctorUser.id,
      departmentId: heart.id,
      title: "BS.CKII",
      specialization: "Can thiệp tim mạch",
      bio: "Hơn hai mươi năm kinh nghiệm",
      consultationFee: 300000,
    },
  });
  const pack = await prisma.package.create({
    data: {
      name: "Gói khám sức khỏe tổng quát",
      slug: "goi-kham-tong-quat",
      departmentId: heart.id,
      basePrice: 1_000_000,
      serviceFee: 50_000,
      isPopular: true,
      summary: "Kiểm tra toàn diện",
      items: { create: [{ name: "Điện tâm đồ", price: 200_000, included: true }, { name: "Siêu âm tim", price: 300_000, included: true }] },
    },
  });
  const faq = await prisma.fAQ.create({
    data: { question: "Làm sao để hủy lịch hẹn?", answer: "Vào mục lịch hẹn và chọn hủy.", category: "booking", keywords: ["hủy lịch"] },
  });
  await PublicSearchService.refresh();
  return { heart, skin, doctor, pack, faq };
};

test("search matches Vietnamese text without accents, by prefix and across fields", async () => {
  const { heart, doctor, pack, faq } = await seedCatalog();

  assert.deepEqual((await search("tim mach", "department")).map((item) => item.id), [heart.id]);
  assert.deepEqual((await search("Tim Mạch", "department")).map((item) => item.id), [heart.id]);
  // Gõ dở vẫn khớp tiền tố.
  assert.ok((await search("tim ma", "department")).some((item) => item.id === heart.id));
  // Từ khóa triệu chứng và nội dung.
  assert.ok((await search("dau nguc")).some((item) => item.id === heart.id));
  // Bác sĩ: họ tên (có chức danh) kết hợp tên chuyên khoa ở trường khác.
  const byName = await search("nguyen minh hung tim mach", "doctor");
  assert.deepEqual(byName.map((item) => item.id), [doctor.id]);
  assert.equal(byName[0].departmentName, "Tim mạch");
  assert.equal(byName[0].price, 300000);
  // Gói khám: tên hạng mục bên trong gói, giá = tổng hạng mục đã gồm + phí dịch vụ.
  const byItem = await search("dien tam do", "package");
  assert.deepEqual(byItem.map((item) => item.id), [pack.id]);
  assert.equal(byItem[0].price, 550_000);
  // Hỏi đáp: có danh mục thì dẫn tới trang hỏi đáp theo danh mục.
  const answers = await search("huy lich", "faq");
  assert.deepEqual(answers.map((item) => item.id), [faq.id]);
  assert.equal(answers[0].url, "/hoi-dap?category=booking");
});

test("mọi từ phải khớp trước; không có thì lấy mục khớp nhiều từ nhất và báo là gần đúng", async () => {
  const { heart, skin } = await seedCatalog();
  const near = (await http.request("/api/v1/search?q=" + encodeURIComponent("đau ngực dữ dội quá"))).body.data;
  assert.deepEqual([near.near, near.items.map((item: Item) => item.id)], [true, [heart.id]]);
  const exact = (await http.request("/api/v1/search?q=" + encodeURIComponent("da liễu"))).body.data;
  assert.deepEqual([exact.near, exact.items[0].id], [false, skin.id]);
  // Chỉ trùng một từ trong nhiều từ thì chưa đủ gần.
  const none = (await http.request("/api/v1/search?q=" + encodeURIComponent("tim xe may cu"))).body.data;
  assert.deepEqual([none.near, none.items], [false, []]);
});

test("khớp trọn từ thắng khớp nửa từ, hỏi bác sĩ nam nữ không đoán bừa, loại đông không che loại khác", async () => {
  const { heart } = await seedCatalog();
  const kids = await prisma.department.create({ data: { name: "Khoa nhi", slug: "khoa-nhi" } });
  await prisma.department.create({ data: { name: "Khoa nội tiết", slug: "khoa-noi-tiet", symptomKeywords: ["khát nhiều"] } });
  for (let index = 0; index < 6; index += 1) {
    const user = await prisma.user.create({ data: { fullName: `Trần Thị Lan ${index}`, email: `lan${index}@example.test`, phone: `090200000${index}`, role: "DOCTOR", isEmailVerified: true } });
    await prisma.doctorProfile.create({ data: { slug: `lan-${index}`, userId: user.id, departmentId: heart.id, title: "BS.", consultationFee: 100000 } });
  }
  await PublicSearchService.refresh();

  assert.deepEqual((await search("khoa nhi")).map((item) => item.id), [kids.id]);
  const women = (await http.request("/api/v1/search?q=" + encodeURIComponent("bác sĩ nữ"))).body.data;
  // Hệ thống không lưu giới tính bác sĩ: chỉ liệt kê bác sĩ và báo chưa khớp đủ, không đoán theo tên.
  assert.deepEqual([women.totals, women.near], [{ doctor: await prisma.doctorProfile.count() }, true]);
  const namedNam = await prisma.user.create({ data: { fullName: "Đỗ Hoài Nam", email: "nam@example.test", role: "DOCTOR", isEmailVerified: true } });
  await prisma.doctorProfile.create({ data: { slug: "hoai-nam", userId: namedNam.id, departmentId: heart.id, title: "BS.", consultationFee: 100000 } });
  await PublicSearchService.refresh();
  assert.deepEqual((await search("bác sĩ nam")).map((item) => item.title.includes("Hoài Nam")), [true]);
  const mixed = (await http.request("/api/v1/search?limit=6&q=" + encodeURIComponent("tim mạch"))).body.data;
  assert.ok(["department", "doctor", "package"].every((type) => mixed.items.some((item: Item) => item.type === type)));
});

test("bài viết đã xuất bản tìm được, có dấu hay không dấu; bản nháp thì không", async () => {
  await prisma.article.deleteMany();
  const content = "Nội dung bài viết. ".repeat(20);
  await prisma.article.create({ data: { slug: "phong-tang-huyet-ap", title: "Phòng tăng huyết áp", summary: "Ăn nhạt, vận động", content, status: "PUBLISHED", publishedAt: new Date() } });
  await prisma.article.create({ data: { slug: "nhap", title: "Huyết áp bản nháp", content } });
  await PublicSearchService.refresh();
  assert.deepEqual((await search("huyet ap")).map((item) => [item.type, item.url]), [["article", "/kien-thuc/phong-tang-huyet-ap"]]);
  for (const q of ["huyết áp", "huyet ap"]) {
    const { data } = (await http.request("/api/v1/articles?q=" + encodeURIComponent(q))).body;
    assert.deepEqual([data.pagination.total, data.items[0].slug], [1, "phong-tang-huyet-ap"], q);
  }
});

test("the type filter applies and junk input is safe", async () => {
  await seedCatalog();
  assert.deepEqual(await search("tim mach", "faq"), []);
  assert.deepEqual(await search("x"), []);
  assert.deepEqual(await search("!!! ... :*"), []);
  // Ký tự đặc biệt của tsquery/SQL không làm hỏng truy vấn.
  assert.equal((await http.request("/api/v1/search?q=" + encodeURIComponent("tim' | !mach & (x):* --"))).status, 200);
});

test("title matches rank above body-only matches", async () => {
  const { heart } = await seedCatalog();
  const ranked = await search("tim mach");
  assert.equal(ranked[0].id, heart.id);
  assert.ok(ranked.length >= 3);
});

test("a typo falls back to trigram similarity on the title", async () => {
  const { heart } = await seedCatalog();
  const fuzzy = await search("tim mahc", "department");
  assert.deepEqual(fuzzy.map((item) => item.id), [heart.id]);
});

test("content changes show up after a refresh and inactive items are excluded", async () => {
  const { skin } = await seedCatalog();
  assert.equal((await search("da lieu", "department")).length, 1);

  await prisma.department.update({ where: { id: skin.id }, data: { isActive: false } });
  // View vật chất giữ ảnh chụp cho tới khi làm mới.
  assert.equal((await search("da lieu", "department")).length, 1);
  await PublicSearchService.refresh();
  assert.equal((await search("da lieu", "department")).length, 0);
});

test("bs + tên ra đúng bác sĩ; mọi danh sách tìm không phân biệt dấu; trả tổng số theo loại", async () => {
  const { heart, doctor, pack } = await seedCatalog();
  // Bác sĩ khác chỉ nhắc tới chữ "hùng" trong phần giới thiệu phải đứng sau người tên Hùng.
  const other = await prisma.user.create({ data: { fullName: "Lê An", email: "an.search@example.test", phone: "0901000222", role: "DOCTOR", isEmailVerified: true } });
  await prisma.doctorProfile.create({ data: { slug: "le-an", userId: other.id, departmentId: heart.id, title: "BS.", bio: "Học trò của thầy Hùng", consultationFee: 100000 } });
  await PublicSearchService.refresh();

  const response = await http.request("/api/v1/search?limit=1&q=" + encodeURIComponent("bs hùng"));
  assert.equal(response.body.data.items[0].id, doctor.id);
  assert.equal(response.body.data.totals.doctor, 2);

  const ids = async (path: string) => {
    const { data } = (await http.request(path)).body;
    return (data.items ?? data).map((item: { id: string }) => item.id).sort();
  };
  for (const path of ["/api/v1/doctors/catalog?search=", "/api/v1/doctors?search=", "/api/v1/packages?search=", "/api/v1/packages/catalog?search="]) {
    const [accented, plain] = [path.includes("doctors") ? "minh hùng" : "tổng quát", path.includes("doctors") ? "minh hung" : "tong quat"];
    assert.deepEqual(await ids(path + encodeURIComponent(accented)), [path.includes("doctors") ? doctor.id : pack.id], path);
    assert.deepEqual(await ids(path + encodeURIComponent(plain)), [path.includes("doctors") ? doctor.id : pack.id], path);
  }
});
