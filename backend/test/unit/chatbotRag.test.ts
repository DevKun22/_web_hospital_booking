import assert from "node:assert/strict";
import test from "node:test";

import { contentHash, departmentDoc, departmentSectionDocs, doctorDoc, faqDoc, packageDoc, policyDoc, siteDoc } from "../../src/services/chatbot/rag/chunker.js";
import { chatbotReplies } from "../../src/services/chatbot/chatbot.responses.js";
import { answerFromSources, extractiveAnswer, isQuotedFrom, staysWithinSources } from "../../src/services/chatbot/rag/generator.js";
import { normalizeVector } from "../../src/services/chatbot/rag/embedder.js";
import { confidenceOf, KnowledgeIndex, spokenCoverage, tokenize } from "../../src/services/chatbot/rag/retriever.js";
import type { KnowledgeChunk, KnowledgeDoc, RetrievedChunk } from "../../src/services/chatbot/rag/rag.types.js";
import { decide, understand } from "../../src/services/chatbot/language/understand.js";
import { acceptedRewrite, withConversationTopic } from "../../src/services/chatbot/flows/info.flow.js";

const chunk = (id: string, doc: Omit<KnowledgeDoc, "sourceId" | "url">, embedding: number[] | null = null): KnowledgeChunk => ({
  id,
  sourceId: id,
  url: null,
  embedding,
  ...doc,
});

const corpus = [
  chunk("faq-fast", { sourceType: "FAQ", title: "Khám tổng quát có cần nhịn ăn không?", content: "Câu hỏi: Khám tổng quát có cần nhịn ăn không?\nTrả lời: Bạn nên nhịn ăn 8 giờ trước khi lấy máu xét nghiệm." }),
  chunk("pack-vip", { sourceType: "PACKAGE", title: "Gói khám sức khỏe tổng quát VIP", content: "Gói khám sức khỏe tổng quát VIP thuộc chuyên khoa Nội. Giá: 2.500.000 đồng. Hạng mục gồm: siêu âm bụng, điện tim." }),
  chunk("dept-tm", { sourceType: "DEPARTMENT", title: "Khoa tim mạch", content: "Chuyên khoa Khoa tim mạch. Triệu chứng, vấn đề thường gặp: đau ngực, hồi hộp, khó thở khi gắng sức." }),
  chunk("dept-da", { sourceType: "DEPARTMENT", title: "Da liễu", content: "Chuyên khoa Da liễu. Triệu chứng, vấn đề thường gặp: nổi mẩn, ngứa, mụn trứng cá." }),
];

test("tokenize bỏ dấu, bỏ từ đệm và giữ cụm hai từ", () => {
  const { words, all } = tokenize("Tôi muốn khám xét nghiệm máu");
  assert.deepEqual(words, ["kham", "xet", "nghiem", "mau"]);
  assert.ok(all.includes("xet_nghiem"));
});

test("truy hồi tìm theo từ và xếp đúng đoạn lên đầu", () => {
  const index = new KnowledgeIndex(corpus);
  const hits = index.search("gói khám tổng quát VIP giá bao nhiêu");
  assert.equal(hits[0].chunk.id, "pack-vip");
  assert.ok(hits.every((hit) => hit.similarity === null));
});

test("truy hồi lọc theo loại nguồn và trả rỗng khi câu hỏi không liên quan", () => {
  const index = new KnowledgeIndex(corpus);
  const onlyDepartments = index.search("đau ngực khó thở", { types: ["DEPARTMENT"] });
  assert.deepEqual(onlyDepartments.map((hit) => hit.chunk.id), ["dept-tm"]);
  assert.deepEqual(index.search("thời tiết hôm nay thế nào"), []);
});

test("truy hồi theo ngữ nghĩa bắt được câu không trùng từ khi có vector", () => {
  const withVectors = [
    chunk("a", { sourceType: "FAQ", title: "Nhịn ăn trước xét nghiệm", content: "Trả lời: Nên nhịn ăn 8 giờ." }, normalizeVector([1, 0.1, 0])),
    chunk("b", { sourceType: "FAQ", title: "Giờ làm việc", content: "Trả lời: Thứ hai đến thứ bảy." }, normalizeVector([0, 1, 0.2])),
  ];
  const index = new KnowledgeIndex(withVectors);
  assert.equal(index.embeddedCount, 2);
  // Câu hỏi không có từ nào trùng nhưng vector gần đoạn "a".
  const hits = index.search("để bụng đói trước khi lấy máu", { queryVector: normalizeVector([0.95, 0.15, 0]) });
  assert.equal(hits[0].chunk.id, "a");
  assert.ok((hits[0].similarity ?? 0) > 0.9);
});

const retrieved = (chunks: KnowledgeChunk[]): RetrievedChunk[] => chunks.map((item) => ({ chunk: item, score: 1, coverage: 1, similarity: null }));

test("sinh câu trả lời: chấp nhận khi nguồn hợp lệ và quy về mã đoạn thật", async () => {
  const answer = await answerFromSources({
    question: "Có cần nhịn ăn không?",
    chunks: retrieved(corpus.slice(0, 2)),
    generate: async () => JSON.stringify({ answerable: true, reply: "Bạn nên nhịn ăn 8 giờ trước khi lấy máu.", sources: ["S1"] }),
  });
  assert.deepEqual(answer, { reply: "Bạn nên nhịn ăn 8 giờ trước khi lấy máu.", sourceIds: ["faq-fast"] });
});

test("sinh câu trả lời: bỏ khi AI báo không đủ căn cứ, nêu nguồn lạ, không nêu nguồn hoặc trả sai định dạng", async () => {
  const ask = (text: string) =>
    answerFromSources({ question: "?", chunks: retrieved(corpus.slice(0, 2)), generate: async () => text });
  assert.equal(await ask(JSON.stringify({ answerable: false, reply: "", sources: [] })), null);
  assert.equal(await ask(JSON.stringify({ answerable: true, reply: "Giá 1 đồng.", sources: ["S9"] })), null);
  assert.equal(await ask(JSON.stringify({ answerable: true, reply: "Giá 1 đồng.", sources: ["S1", "S9"] })), null);
  assert.equal(await ask(JSON.stringify({ answerable: true, reply: "Giá 1 đồng.", sources: [] })), null);
  assert.equal(await ask("không phải JSON"), null);
});

test("sinh câu trả lời: lỗi gọi AI được ném ra để bên gọi dùng đường lùi", async () => {
  await assert.rejects(
    answerFromSources({
      question: "?",
      chunks: retrieved(corpus.slice(0, 1)),
      generate: async () => {
        throw new Error("timeout");
      },
    }),
    /timeout/,
  );
});

test("đường lùi lấy nguyên văn phần trả lời của FAQ", () => {
  const answer = extractiveAnswer(retrieved([corpus[0]]));
  assert.equal(answer?.reply, "Bạn nên nhịn ăn 8 giờ trước khi lấy máu xét nghiệm.");
  assert.deepEqual(answer?.sourceIds, ["faq-fast"]);
  assert.equal(extractiveAnswer([]), null);
});

test("lời gợi ý chuyên khoa nêu đúng tên khoa, đúng căn cứ và lưu ý không thay chẩn đoán", () => {
  const matched = chatbotReplies.triageMatched("Khoa tim mạch", null, ["hồi hộp"]);
  assert.match(matched, /"hồi hộp".*Khoa tim mạch/);
  const fallback = chatbotReplies.triageFallback("Khoa tổng quát");
  assert.match(fallback, /chưa đủ căn cứ/);
  for (const reply of [matched, fallback]) assert.match(reply, /không thay thế chẩn đoán/);
});

test("dựng đoạn tri thức: đủ thông tin nghiệp vụ và băm ổn định theo nội dung", () => {
  const faq = faqDoc({ id: "1", question: "Giờ làm việc?", answer: "7h đến 17h." });
  assert.match(faq.content, /Trả lời: 7h đến 17h\./);
  assert.equal(faq.url, "/hoi-dap");
  assert.equal(contentHash(faq), contentHash({ ...faq }));
  assert.notEqual(contentHash(faq), contentHash({ ...faq, content: `${faq.content} thêm` }));

  const dept = departmentDoc({ id: "d", name: "Nhi", slug: "khoa-nhi", description: "Khám trẻ em", triageDescription: null, symptomKeywords: ["sốt", "ho"] });
  assert.match(dept.content, /sốt, ho/);
  assert.equal(dept.url, "/chuyen-khoa/khoa-nhi");

  const doctor = doctorDoc({ id: "x", slug: "nguyen-minh-hung", title: "BS.CKII", specialization: "Nội tim mạch", bio: null, motto: "Tận tâm trong từng buổi khám", careerTimeline: [{ period: "2010-2015", place: "Bệnh viện A", role: "Bác sĩ điều trị" }], memberships: ["Hội Tim mạch"], expertise: ["Siêu âm tim"], experience: 18, consultationFee: 200000, user: { fullName: "Nguyễn Minh Hùng" }, department: { name: "Khoa tổng quát" } });
  assert.equal(doctor.title, "BS.CKII Nguyễn Minh Hùng");
  assert.match(doctor.content, /Tận tâm trong từng buổi khám/);
  assert.match(doctor.content, /2010-2015 Bệnh viện A \(Bác sĩ điều trị\)/);
  assert.match(doctor.content, /Hội Tim mạch/);
  assert.match(doctor.content, /Siêu âm tim/);
  assert.match(doctor.content, /18 năm/);
  assert.equal(doctor.url, "/bac-si/nguyen-minh-hung");

  const pack = packageDoc({ id: "p", name: "Gói A", slug: null, summary: null, description: null, note: null, audience: ["Người trên 40 tuổi"], resultTime: "Trong ngày", faq: [{ question: "Có cần nhịn ăn không?", answer: "Nên nhịn ăn 8 giờ." }, { question: "x" }], basePrice: 800000, serviceFee: 50000, isBHYTSupport: true, department: null, items: [{ name: "Điện tim", price: 0, included: true }, { name: "CT", price: 0, included: false }] });
  assert.match(pack.content, /850\.000 đồng/);
  assert.equal(pack.url, null);
  assert.match(pack.content, /Điện tim/);
  assert.doesNotMatch(pack.content, /CT/);
  assert.match(pack.content, /bảo hiểm y tế/);
  assert.match(pack.content, /Người trên 40 tuổi/);
  assert.match(pack.content, /Trong ngày/);
  assert.match(pack.content, /Nên nhịn ăn 8 giờ/);
  // Dữ liệu JSON hỏng không làm hỏng việc dựng đoạn.
  assert.doesNotThrow(() => packageDoc({ ...({} as Parameters<typeof packageDoc>[0]), id: "q", name: "Q", slug: null, summary: null, description: null, note: null, audience: "sai", resultTime: null, faq: 5, basePrice: 1, serviceFee: 0, isBHYTSupport: false, department: null, items: [] }));
});

test("mỗi mục giới thiệu chuyên khoa là một đoạn tri thức riêng, mục trống bị bỏ", () => {
  const docs = departmentSectionDocs({ id: "d", name: "Nhi", slug: "khoa-nhi", sections: [{ title: "Tổng quan", body: "Khám trẻ em" }, { title: "Trống", body: "" }, { title: "Thiết bị", body: "Máy siêu âm" }] });
  assert.equal(docs.length, 2);
  assert.deepEqual(docs.map((doc) => doc.sourceId), ["d#0", "d#2"]);
  assert.equal(docs[1].url, "/chuyen-khoa/khoa-nhi#thiet-bi");
  assert.match(docs[1].content, /Máy siêu âm/);
  assert.deepEqual(departmentSectionDocs({ id: "d", name: "Nhi", slug: "khoa-nhi", sections: "hỏng" }), []);
});

test("đoạn chính sách và liên hệ phản ánh cấu hình; thiếu thông tin liên hệ thì bỏ qua", () => {
  const policy = policyDoc({ bookingHoldMinutes: 10, reminderLeadMinutes: 180, patientCancelCutoffHours: 2 });
  assert.match(policy.content, /giữ 10 phút/);
  assert.match(policy.content, /2 giờ trước giờ khám/);
  const reminder = (reminderLeadMinutes: number) => policyDoc({ bookingHoldMinutes: 10, reminderLeadMinutes, patientCancelCutoffHours: 2 }).content;
  assert.match(reminder(180), /khoảng 3 giờ\./);
  assert.match(reminder(15), /khoảng 15 phút\./);
  assert.match(reminder(90), /khoảng 1 giờ 30 phút\./);
  assert.equal(siteDoc({ hospitalName: "DevKunCare" }), null);
  const site = siteDoc({ hospitalName: "DevKunCare", hotline: "1900 0000", address: "1 Đường A" });
  assert.match(site?.content ?? "", /1900 0000/);
});

test("định tuyến bằng quy tắc: chào, hỏi chức năng, làm lại không cần AI", () => {
  const operation = (message: string) => decide(understand(message))?.operation ?? null;
  assert.equal(operation("Xin chào!"), "GREETING");
  assert.equal(operation("hi"), "GREETING");
  assert.equal(operation("bạn làm được gì?"), "ASK_CAPABILITIES");
  assert.equal(operation("làm lại từ đầu"), "RESET_FLOW");
  assert.equal(operation("chào bác sĩ Hùng cho tôi hỏi giá khám"), null);
  assert.equal(operation("tôi bị đau đầu 3 ngày"), null);
});

test("câu hỏi tự nhiên nhiều từ đệm vẫn tìm được đoạn đúng nhờ trọng số từ hiếm", () => {
  const index = new KnowledgeIndex([
    ...corpus,
    chunk("policy", { sourceType: "POLICY", title: "Chính sách đặt lịch, hủy lịch và nhắc lịch", content: "Người khám tự hủy lịch được cho đến 2 giờ trước giờ khám; sau mốc này cần liên hệ nhân viên." }),
  ]);
  const hits = index.search("hủy lịch trong bao lâu thì được");
  assert.equal(hits[0]?.chunk.id, "policy");
});

test("đường lùi cho chuyên khoa nối thành một đoạn và kèm lưu ý không phải chẩn đoán", () => {
  const answer = extractiveAnswer(retrieved([corpus[2]]));
  assert.doesNotMatch(answer?.reply ?? "", /\n/);
  assert.match(answer?.reply ?? "", /không thay thế chẩn đoán/);
  // Câu không gọi tên khoa thì không được lấy nội dung khoa làm câu trả lời.
  assert.equal(extractiveAnswer(retrieved([corpus[2]]), "tôi bị đau dạ dày"), null);
});

test("bộ nhớ đệm: hết hạn theo thời gian, theo phiên bản kho và loại mục cũ nhất khi đầy", async () => {
  const { TtlCache } = await import("../../src/utils/ttlCache.js");
  const cache = new TtlCache<string>(2, 30);
  cache.set("a", "1", 1);
  assert.equal(cache.get("a", 1), "1");
  assert.equal(cache.get("a", 2), undefined);

  cache.set("a", "1", 1);
  cache.set("b", "2", 1);
  cache.set("c", "3", 1);
  assert.equal(cache.get("a", 1), undefined);
  assert.equal(cache.get("c", 1), "3");

  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(cache.get("c", 1), undefined);
});

test("bài viết Markdown: cắt theo mục, gộp mục ngắn, tách mục dài và neo đúng theo tiêu đề mục", async () => {
  const { articleDocs, splitArticleSections, stripMarkdown } = await import("../../src/services/chatbot/rag/chunker.js");
  const long = "Câu dài về dinh dưỡng và nước uống mỗi ngày. ".repeat(18);
  const markdown = [
    "Giới thiệu ngắn về bài.",
    "## Uống đủ nước",
    long,
    "## Mục ngắn",
    "Chỉ một câu.",
    "## Khi nào cần đi khám",
    long + "\n\n" + long + "\n\n" + long,
  ].join("\n\n");

  const sections = splitArticleSections(markdown);
  assert.ok(sections.length >= 4);
  assert.ok(sections.every((section) => section.body.length <= 1500));
  assert.ok(sections.some((section) => section.body.includes("Chỉ một câu")), "mục ngắn vẫn còn nội dung");

  const docs = articleDocs({ id: "a1", slug: "an-uong", title: "Ăn uống mùa nóng", summary: "Tóm tắt", content: markdown, department: { name: "Khoa tổng quát" } });
  assert.ok(docs.every((doc) => doc.sourceType === "ARTICLE" && doc.title === "Ăn uống mùa nóng"));
  assert.equal(new Set(docs.map((doc) => doc.sourceId)).size, docs.length, "mỗi đoạn có mã riêng");
  assert.ok(docs.some((doc) => doc.url === "/kien-thuc/an-uong#khi-nao-can-di-kham"));
  assert.match(docs[0].content, /Liên quan chuyên khoa Khoa tổng quát/);

  assert.equal(stripMarkdown("**Đậm** và [liên kết](https://x.test) cùng `mã`\n\n\n\n- mục"), "Đậm và liên kết cùng mã\n\n- mục");
});

test("nguồn Kun giữ neo đúng của tiêu đề trùng sau khi gộp mục ngắn", async () => {
  const { articleDocs } = await import("../../src/services/chatbot/rag/chunker.js");
  const long = "Nội dung dài của mục tài liệu kiểm thử. ".repeat(10);
  const content = [
    "## **Lưu ý**\nNgắn.",
    `### Lưu ý\n${long}`,
    `## [Lưu ý 2](/hoi-dap)\n${long}`,
    `## Bài viết\n${long}`,
    `## Related title\n${long}`,
  ].join("\n\n");
  const docs = articleDocs({ id: "a2", slug: "kiem-thu-neo", title: "Kiểm thử neo", summary: null, content, department: null });
  assert.deepEqual(docs.map(doc => doc.url?.split("#")[1]), ["luu-y-2", "luu-y-2-2", "bai-viet-2", "related-title-2"]);
  assert.match(docs[0].content, /Ngắn/);
});

test("đường lùi chỉ trả lời khi đoạn đầu khớp rõ; khớp lơ mơ thì để Kun nói chưa có thông tin", () => {
  const weak: RetrievedChunk = { chunk: corpus[0], score: 1, coverage: 0.5, similarity: 0.5 };
  const strongByWords: RetrievedChunk = { chunk: corpus[0], score: 1, coverage: 0.9, similarity: null };
  const strongByMeaning: RetrievedChunk = { chunk: corpus[0], score: 1, coverage: 0.3, similarity: 0.8 };
  assert.equal(extractiveAnswer([weak]), null);
  assert.ok(extractiveAnswer([strongByWords]));
  assert.ok(extractiveAnswer([strongByMeaning]));
});

test("đoạn thông tin liên hệ dùng các cách gọi người dùng hay hỏi để tìm theo từ cũng bắt được", () => {
  const doc = siteDoc({ hospitalName: "DevKunCare", hotline: "0352412318", address: "Số 1 Võ Văn Ngân", workingHours: "8h-17h", email: "a@b.vn" });
  const index = new KnowledgeIndex([{ ...(doc as KnowledgeDoc), id: "site", embedding: null }, ...corpus]);
  assert.equal(index.search("cho mình số điện thoại liên hệ")[0]?.chunk.id, "site");
  assert.equal(index.search("bệnh viện mở cửa mấy giờ làm việc")[0]?.chunk.id, "site");
});

test("câu nối tiếp ngắn được ghép với câu hỏi thông tin trước đó; câu dài, câu đầu và luồng đặt lịch giữ nguyên", () => {
  const info = { message: "Khi trời nắng nóng nên làm gì?", intent: "GENERAL_HOSPITAL_INFO" };
  assert.equal(withConversationTopic("Dấu hiệu gì?", info), "Khi trời nắng nóng nên làm gì. Dấu hiệu gì?");
  const long = "cho tôi biết các dấu hiệu say nắng ở trẻ nhỏ";
  assert.equal(withConversationTopic(long, info), long);
  assert.equal(withConversationTopic("Dấu hiệu gì?", { message: null, intent: null }), "Dấu hiệu gì?");
  assert.equal(withConversationTopic("ngày mai", { message: "đặt lịch khám tim", intent: "BOOK_APPOINTMENT" }), "ngày mai");
});

import FollowUp, { applyFocus, withFocusName } from "../../src/services/chatbot/flows/follow-up.js";
import { sanitizeBookingDraft } from "../../src/services/chatbot/rules/draft-sanitizer.js";
import { foldVietnamese } from "../../src/services/chatbot/rules/text-normalizer.js";

test("gợi ý bước tiếp theo theo chủ đề: bác sĩ, gói khám, khoa, chính sách", () => {
  const doctor = FollowUp.actionsFor({ type: "doctor", id: "d1", name: "BS An", departmentId: "k1" }, []);
  assert.deepEqual(doctor.map((action) => action.type), ["VIEW_DOCTOR", "START_BOOKING", "VIEW_DEPARTMENT"]);
  assert.equal(doctor[0].payload.doctorId, "d1");

  const pack = FollowUp.actionsFor({ type: "package", id: "p1", name: "Gói Tổng Quát" }, []);
  assert.match(String(pack[0].payload.question), /Gói Tổng Quát gồm/);
  assert.equal(pack[1].type, "VIEW_PACKAGE");

  const department = FollowUp.actionsFor({ type: "department", id: "k1", name: "Tim mạch" }, []);
  assert.deepEqual(department.map((action) => action.type), ["VIEW_DEPARTMENT", "ASK_QUESTION", "ASK_QUESTION"]);
  assert.notEqual(department[1].payload.question, department[2].payload.question);

  const policy = FollowUp.actionsFor(null, [chunk("policy", { sourceType: "POLICY", title: "Chính sách đặt lịch", content: "x" })]);
  assert.equal(policy[0].type, "START_BOOKING");
});

test("câu có đại từ chỉ chủ đề được thêm tên; câu đã nêu tên hoặc quá dài thì giữ nguyên", () => {
  const focus = { type: "package" as const, id: "p1", name: "Gói Tổng Quát" };
  assert.equal(withFocusName("Gói này giá bao nhiêu?", focus, foldVietnamese), "Gói này giá bao nhiêu (Gói Tổng Quát)");
  assert.equal(withFocusName("giá gói tổng quát bao nhiêu", focus, foldVietnamese), "giá gói tổng quát bao nhiêu");
  assert.equal(withFocusName("giá bao nhiêu", focus, foldVietnamese), "giá bao nhiêu");
  assert.equal(withFocusName("Gói này giá bao nhiêu?", undefined, foldVietnamese), "Gói này giá bao nhiêu?");
  const long = "tôi muốn biết thêm rất nhiều điều về gói này nếu có thể nói cho mình nghe";
  assert.equal(withFocusName(long, focus, foldVietnamese), long);
});

test("chủ đề được dùng để điền thứ còn thiếu, không đè lên thứ đã chọn hoặc vừa nêu", () => {
  const focus = { type: "doctor" as const, id: "d1", name: "BS An", departmentId: "k1" };
  const filled = applyFocus({ focus }, "SEARCH_SLOT", {});
  assert.equal(filled.doctorId, "d1");
  assert.equal(filled.departmentId, "k1");
  assert.equal(applyFocus({ focus, doctorId: "d2" }, "SEARCH_SLOT", {}).doctorId, "d2");
  assert.equal(applyFocus({ focus }, "SEARCH_SLOT", { doctorId: "d3" }).doctorId, undefined);
  assert.equal(applyFocus({ focus }, "ASK_INFORMATION", {}).doctorId, undefined);
});

test("bản nháp bỏ chủ đề sai định dạng", () => {
  assert.equal(sanitizeBookingDraft({ focus: { type: "hacker" as never, id: "x", name: "y" } }).focus, undefined);
  assert.equal(sanitizeBookingDraft({ focus: { type: "doctor", id: " ", name: "y" } }).focus, undefined);
  assert.equal(sanitizeBookingDraft({ focus: { type: "doctor", id: "d1", name: "BS An" } }).focus?.id, "d1");
});

test("không có AI: chữ trùng do bỏ dấu không đủ để lấy đoạn đó làm câu trả lời", () => {
  const doctor: RetrievedChunk = {
    chunk: chunk("d1", { sourceType: "DOCTOR", title: "BS.CKII Đỗ Văn Khôi", content: "Chuyên khoa nội tiết. Kinh nghiệm: 10 năm. Phí khám: 260.000 đồng." }),
    score: 1,
    coverage: 1,
    similarity: 0.66,
  };
  assert.equal(extractiveAnswer([doctor], "thời tiết hôm nay thế nào"), null);
  assert.equal(extractiveAnswer([doctor], "có khoa thần kinh không"), null);
  assert.ok(extractiveAnswer([doctor], "bác sĩ Đỗ Văn Khôi khám nội tiết"));
  assert.ok(extractiveAnswer([doctor], "bac si do van khoi"));
  // Gần nghĩa nhưng không gọi tên bác sĩ thì không trả lời bằng bác sĩ đó; đoạn khớp rõ đứng sau vẫn được dùng.
  const close = { ...doctor, similarity: 0.8 };
  const hours: RetrievedChunk = {
    chunk: chunk("s1", { sourceType: "SITE", title: "Giờ làm việc", content: "Mấy giờ mở cửa, đóng cửa. Trả lời: 7h đến 17h." }),
    score: 0.5,
    coverage: 0.9,
    similarity: 0.7,
  };
  assert.equal(extractiveAnswer([close], "có khoa nội tiết và kinh nghiệm không"), null);
  assert.match(extractiveAnswer([close, hours], "mấy giờ mở cửa")?.reply ?? "", /7h đến 17h/);
  assert.equal(spokenCoverage("bac si do van khoi", "gì cũng được"), null);
});

test("mức tin cậy: điểm của câu hỏi thật rơi đúng mức", () => {
  const level = (...scores: [number, number | null][]) => confidenceOf(scores.map(([coverage, similarity]) => ({ coverage, similarity })));
  // Điểm lấy từ nhật ký: MRI, giữ xe, bảo hiểm Prudential, địa chỉ nhà cung cấp dữ liệu, giá khám của một bác sĩ.
  assert.equal(level([0, 0.634], [0, 0.652]), "PARTIAL");
  assert.equal(level([0, 0.617], [0.23, 0.61]), "WEAK");
  assert.equal(level([1, 0.68]), "PARTIAL");
  assert.equal(level([0.37, 0.689], [0.61, 0.77]), "STRONG");
  // Đoạn giống nhất và đoạn trùng từ là hai đoạn khác nhau thì chưa gọi là chắc.
  assert.equal(level([0.1, 0.8], [1, 0.6]), "PARTIAL");
  // Không có vector: chỉ dựa vào từ khóa.
  assert.equal(level([0.75, null]), "STRONG");
  assert.equal(level([0.55, null]), "PARTIAL");
});

test("trích nguyên văn: đúng từng chữ có dấu, bỏ qua hoa thường, dấu câu và dấu ba chấm", () => {
  const source = "Người khám tự hủy lịch được cho đến 2 giờ trước giờ khám; sau mốc này cần liên hệ nhân viên.";
  for (const quote of ["tự hủy lịch được cho đến 2 giờ trước giờ khám", "SAU MỐC NÀY, cần liên hệ nhân viên", "Người khám tự hủy lịch … cần liên hệ nhân viên"]) assert.ok(isQuotedFrom(quote, source), quote);
  for (const quote of ["tự hủy lịch được cho đến 3 giờ trước giờ khám", "tu huy lich duoc cho den 2 gio", "nhân viên", "", "...", "hủy lịch miễn phí bất cứ lúc nào"]) assert.ok(!isQuotedFrom(quote, source), quote);
});

test("nguồn chỉ hơi gần thì phải trích được nguyên văn; nguồn chắc thì giữ như trước", async () => {
  const chunks = retrieved(corpus.slice(0, 2));
  const words = chunks[0].chunk.content.split(/\s+/).slice(0, 6).join(" ");
  const ask = (confidence: "STRONG" | "PARTIAL", quotes: unknown) =>
    answerFromSources({ question: "?", chunks, confidence, generate: async () => JSON.stringify({ answerable: true, reply: "Quý khách nên làm theo hướng dẫn.", sources: ["S1"], quotes }) });
  assert.ok(await ask("PARTIAL", [{ source: "S1", text: words }]));
  // Trích từ đoạn không dẫn, trích bịa, không trích, trích sai dạng.
  for (const quotes of [[{ source: "S2", text: words }], [{ source: "S1", text: "cơ sở có bãi giữ xe miễn phí" }], [], undefined, "x"]) {
    assert.equal(await ask("PARTIAL", quotes), null, JSON.stringify(quotes));
    assert.ok(await ask("STRONG", quotes), JSON.stringify(quotes));
  }
});

test("câu nối tiếp do AI viết lại: chỉ nhận khi mọi điều đều đã có trong cuộc trò chuyện", () => {
  const context = ["khoa mắt khám những bệnh gì", "Khoa mắt"];
  const message = "đi khám ở đó cần chuẩn bị gì trước không";
  assert.equal(acceptedRewrite("đi khám khoa mắt cần chuẩn bị gì trước không", message, context), "đi khám khoa mắt cần chuẩn bị gì trước không");
  for (const [rewrite, why] of [
    ["đi khám khoa tim mạch cần siêu âm điện tim gì trước", "thêm điều chưa ai nói"],
    ["đi khám khoa mắt giá 500 cần chuẩn bị gì trước", "thêm con số"],
    ["khoa mắt khám những bệnh gì", "đánh rơi điều vừa hỏi"],
    [message, "không thêm được gì"],
    ["", "rỗng"],
    [null, "không viết lại"],
  ] as const) assert.equal(acceptedRewrite(rewrite, message, context), null, why);
  assert.equal(acceptedRewrite("đi khám khoa mắt cần chuẩn bị gì trước không", message, []), null, "chưa có câu nào trước đó");
});

test("chỉ nguồn hơi gần mới phải trích dẫn; nguồn chắc không bắt AI viết thêm", async () => {
  const asked: string[] = [];
  const generate = async ({ systemPrompt }: { systemPrompt: string }) => { asked.push(systemPrompt); return "{}"; };
  for (const confidence of ["STRONG", "PARTIAL"] as const) await answerFromSources({ question: "?", chunks: retrieved(corpus.slice(0, 1)), confidence, generate });
  assert.deepEqual(asked.map((prompt) => prompt.includes('"quotes"')), [false, true]);
});

test("câu trả lời lẫn chữ của tiếng khác thì bỏ, trừ khi nguồn có chữ đó", () => {
  assert.equal(staysWithinSources("Người mắc bệnh tim mạch, tăng huyết압 nên hạn chế.", ["tăng huyết áp"]), false);
  assert.equal(staysWithinSources("Người tăng huyết áp nên đo ở mức 37°C, BMI ≥ 23 😊", ["tăng huyết áp"]), true);
  assert.equal(staysWithinSources("Chỉ số α", ["Chỉ số α trong máu"]), true);
});
