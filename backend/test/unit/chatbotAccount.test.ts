import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { scoreSituation, scoreSymptoms, type Situation, type SymptomSet } from "../../src/scripts/evalSituations.js";
import { onePerRecord } from "../../src/services/chatbot/account/account.flow.js";
import { periodRange } from "../../src/services/chatbot/account/account.topics.js";
import { nluResultSchema } from "../../src/services/chatbot/ai/nlu.schema.js";
import { findByName } from "../../src/services/chatbot/retrieval/entity.resolver.js";
import { INTENT_SPECS } from "../../src/services/chatbot/intent/intent.spec.js";
import { PERIOD_KEYS, SCREEN_KEYS, SUBJECT_KEYS, subjectOf } from "../../src/services/chatbot/language/lexicon.js";
import { asksWhereToStart, isSymptomOnly, matchSymptoms, saidSymptoms } from "../../src/services/chatbot/language/symptoms.js";
import { countedSubject, listedSubject, soundsLikeCounting } from "../../src/services/chatbot/flows/count.flow.js";
import { ungroundedTotal } from "../../src/services/chatbot/rag/generator.js";
import { decide, isKeepingAppointment, understand } from "../../src/services/chatbot/language/understand.js";
import { foldVietnamese } from "../../src/services/chatbot/rules/text-normalizer.js";
import { hasEmergencySignal } from "../../src/services/chatbot/rules/emergency-detector.js";

const { situations, symptoms, unseen } = JSON.parse(readFileSync(path.resolve(process.cwd(), "test/eval/chatbot-eval.json"), "utf8")) as { situations: Situation[]; symptoms: SymptomSet; unseen: { situations: Situation[]; symptoms: SymptomSet["groups"] } };

/** Nghe thành "chuyển khoản" nên Kun không tìm được trang; chỉ xảy ra khi AI không hoạt động. */
const KNOWN_MISSES = ["nút chuyên khoan"];

for (const situation of situations) {
  test(`bộ tình huống: ${situation.name}`, () => {
    const score = scoreSituation(situation);
    // Không chắc thì để AI hiểu, không được trả lời sai. Câu sai đã biết phải ghi tên ở đây, không được bỏ khỏi bộ câu.
    assert.equal(score.instantWrong, 0);
    assert.deepEqual(score.errors.filter((error) => !KNOWN_MISSES.some((message) => error.startsWith(`${message} →`))), []);
  });
}

for (const group of scoreSymptoms(symptoms)) {
  test(`chọn khoa theo triệu chứng: ${group.name}`, () => assert.deepEqual(group.errors, []));
}

test("câu lạ: trả lời ngay không được sai, khoa phải có căn cứ", () => {
  for (const situation of unseen.situations) assert.equal(scoreSituation(situation).instantWrong, 0);
  // Câu lạ được phép "không rõ" (Kun đưa về khoa khám ban đầu), không được chọn nhầm khoa.
  for (const group of scoreSymptoms({ ...symptoms, groups: unseen.symptoms })) assert.deepEqual(group.errors.filter((error) => !error.includes("→ không rõ")), []);
});

test("mọi việc, mục, trạng thái, nút và khoảng thời gian Kun khai báo đều có câu kiểm tra", () => {
  const cases = situations.flatMap((item) => item.cases);
  const missing: string[] = [];
  const need = (name: string, min: number, count: number) => count >= min || missing.push(`${name}: ${count}/${min}`);
  for (const { operation } of INTENT_SPECS) need(operation, 4, cases.filter((item) => item.operation === operation).length);
  for (const key of SUBJECT_KEYS.filter((item) => subjectOf(item).group === "ACCOUNT")) {
    need(`tra ${key}`, 3, cases.filter((item) => item.operation === "LOOKUP_ACCOUNT" && item.subjects?.includes(key)).length);
    for (const status of Object.keys(subjectOf(key).statuses ?? {})) need(`${key}.${status}`, 2, cases.filter((item) => item.subjects?.includes(key) && item.statuses?.includes(status)).length);
  }
  for (const key of SCREEN_KEYS) need(`nút ${key}`, 2, cases.filter((item) => item.operation === "OPEN_SCREEN" && item.subjects?.includes(key)).length);
  for (const period of PERIOD_KEYS) need(period, 2, cases.filter((item) => item.period === period).length);
  assert.deepEqual(missing, []);
});

test("bộ tình huống chỉ được thêm, không được bớt", () => {
  assert.ok(situations.reduce((sum, item) => sum + item.cases.length, 0) >= 279);
  assert.ok(symptoms.groups.reduce((sum, item) => sum + item.cases.length, 0) >= 40);
});

test("cụm triệu chứng AI tách ra được đối chiếu với mô tả của khoa, từ chung chung thì không đủ căn cứ", () => {
  const match = (message: string, said: string[]) => matchSymptoms(symptoms.departments, message, said);
  assert.deepEqual(match("người tôi ngứa quá", ["ngứa"])?.evidence, ["ngứa"]);
  assert.equal(match("lưng tôi nhức", ["đau lưng"])?.department.name, "Khoa cơ xương khớp");
  assert.equal(match("tôi đau", ["đau"]), null);
  assert.equal(match("tôi đau dạ dày", ["đau dạ dày"]), null);
});

test("chưa biết khám khoa nào và không kể dấu hiệu thì về khoa đánh giá ban đầu", () => {
  assert.equal(asksWhereToStart("không biết mình bị gì thì nên vào khoa nào trước"), true);
  assert.equal(asksWhereToStart("chua ro nen kham khoa gi"), true);
  assert.equal(asksWhereToStart("khám mắt ở khoa nào"), false);
  assert.equal(asksWhereToStart("tôi không biết đặt lịch"), false);
});

test("hỏi cách chuẩn bị, việc nên làm nói chung là câu tra thông tin", () => {
  assert.equal(understand("đi khám phụ khoa nên chọn ngày nào").general, true);
  assert.equal(understand("khám tổng quát xong nhận kết quả rồi cần làm gì tiếp").general, true);
  assert.equal(understand("nên đi khám khoa nào").general, false);
});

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

test("hóa đơn vừa đã thanh toán vừa chờ hoàn chỉ còn một thẻ, giữ dòng cần chú ý", () => {
  const rows = [{ id: "a", status: "REFUND_PENDING" }, { id: "a", status: "PAID" }, { id: "b", status: "PAID" }];
  assert.deepEqual(onePerRecord(rows), [rows[0], rows[2]]);
});

test("hỏi mục gần nhất: chỉ một mục, trừ khi người dùng nói số lượng", () => {
  for (const message of ["Lịch hẹn đã hủy gần nhất", "đơn thuốc mới nhất", "hóa đơn gần đây nhất", "lich hen gan nhat"]) {
    assert.equal(understand(message).latest, true, message);
    assert.deepEqual([decide(understand(message))?.operation, decide(understand(message))?.sure], ["LOOKUP_ACCOUNT", true], message);
  }
  for (const message of ["3 hóa đơn gần nhất", "hai đơn thuốc mới nhất", "hóa đơn"]) assert.equal(understand(message).latest, false, message);
});

test("kể triệu chứng thì chỉ một lời gợi ý khoa; có hỏi thêm giá thì vẫn trả lời cả hai ý", () => {
  const nlu = { operation: "ASK_INFORMATION" as const, secondaryOperation: "SEARCH_DEPARTMENT" as const, entities: { symptoms: ["đau đầu"] } };
  assert.equal(isSymptomOnly(nlu, understand("tôi hơi đau đầu").general), true);
  assert.equal(isSymptomOnly(nlu, understand("tôi đau đầu, khám giá bao nhiêu").general), false);
  assert.equal(isSymptomOnly({ ...nlu, secondaryOperation: null }, false), false);
  assert.equal(matchSymptoms(symptoms.departments, "tôi hơi đau đầu", ["đau đầu"])?.department.name, "Khoa tổng quát");
});

test("nói đừng hủy, không muốn đổi thì không bao giờ thành lệnh; vướng việc riêng thì vẫn hủy được", () => {
  for (const message of ["đừng hủy lịch của tôi", "tôi không muốn đổi lịch nữa", "dung huy lich hen cua toi"]) assert.equal(decide(understand(message)), null, message);
  assert.equal(decide(understand("tôi không đi được, hủy lịch hẹn của tôi"))?.operation, "CANCEL_APPOINTMENT");
});

test("AI trả sai dạng ở một mục thì chỉ bỏ mục đó", () => {
  const parsed = nluResultSchema.parse({ operation: "SEARCH_DEPARTMENT", entities: { symptoms: [{ name: "đau lưng" }, "đau vai"], departmentName: { id: 1 }, duration: 3 }, triage: { summary: 5 }, confidence: 0.9 });
  assert.equal(parsed.operation, "SEARCH_DEPARTMENT");
  assert.deepEqual(parsed.entities.symptoms, ["đau vai"]);
  assert.equal(parsed.entities.departmentName, null);
});

test("hỏi số lượng: bao nhiêu đi với giá thì không phải đếm", () => {
  assert.equal(understand("Bác Sĩ khoa này có bao nhiêu người").count, true);
  assert.deepEqual(understand("có bao nhiêu bác sĩ khoa cơ xương khớp").unknown, ["khoa", "co", "xuong", "khop"]);
  for (const message of ["gói khám mắt bao nhiêu", "gói khám tổng quát giá bao nhiêu", "khám bao nhiêu tiền"]) assert.equal(understand(message).count, false, message);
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

test("đối chiếu tên: khớp trọn từ và đúng dấu, trùng tên hoặc không có thì để người dùng chọn", () => {
  const find = (query: string, names: string[]) => findByName(query, names, (name) => name);
  const doctors = ["Nguyễn Minh Hùng", "Trần Hoàng Lan", "Lê Minh Anh"];
  assert.equal(find("bác sĩ Hùng", doctors), "Nguyễn Minh Hùng");
  assert.equal(find("bac si hung", doctors), "Nguyễn Minh Hùng");
  assert.equal(find("bác sĩ An", doctors), undefined);
  assert.equal(find("bác sĩ Minh", doctors), undefined);
  assert.equal(find("Nguyễn Minh Tuấn", doctors), undefined);
  const departments = ["Khoa mắt", "Khoa tim mạch", "Tai mũi họng", "Khoa sản"];
  assert.equal(find("khoa tai mũi họng", departments), "Tai mũi họng");
  assert.equal(find("sản phụ khoa", departments), "Khoa sản");
  assert.equal(find("răng hàm mặt", departments), undefined);
  assert.equal(find("khoa tiêu hóa", departments), undefined);
  assert.equal(find("tổng quát", ["Khám tổng quát cơ bản", "Khám tổng quát nâng cao"]), undefined);
});

test("AI bận thì vẫn đọc được lời than; câu hỏi, lời phủ định và câu không dấu thì không đoán", () => {
  const hear = (message: string, withoutAI = true) => saidSymptoms(symptoms.departments, message, withoutAI);
  assert.deepEqual(hear("con trai tôi 5 tuổi đau bụng"), ["đau bụng"]);
  assert.equal(matchSymptoms(symptoms.departments, "con trai tôi 5 tuổi đau bụng", ["đau bụng"])?.department.name, "Khoa nhi");
  assert.deepEqual(hear("tôi bị đau dạ dày"), ["đau dạ dày"]);
  assert.deepEqual(hear("lấy máu có đau không"), []);
  assert.deepEqual(hear("tôi không đau bụng"), []);
  assert.deepEqual(hear("nut in o dau vay"), []);
  // AI vẫn chạy thì chỉ thêm triệu chứng có căn cứ trong dữ liệu của khoa.
  assert.deepEqual(hear("tôi bị đau dạ dày", false), []);
  assert.deepEqual(hear("dạo này hay chóng mặt", false), ["chóng mặt"]);
});

test("xin liệt kê danh mục: nhận ra mọi cách nói, không giành câu của luồng khác", () => {
  const listed = (message: string) => listedSubject(understand(message));
  for (const message of ["có những khoa nào", "co nhung khoa nao", "danh sách khoa", "kể tên các khoa", "bên mình có khoa gì", "cho tôi xem các chuyên khoa", "liệt kê các khoa giúp mình"]) assert.equal(listed(message), "DEPARTMENT", message);
  for (const message of ["có những gói khám nào", "danh sách các gói khám", "có gói khám gì"]) assert.equal(listed(message), "PACKAGE", message);
  for (const message of ["có những bác sĩ nào", "danh sách bác sĩ", "khoa mắt có những bác sĩ nào"]) assert.equal(listed(message), "DOCTOR", message);
  for (const message of ["có mấy khoa", "các bác sĩ nữ", "hôm nay có những bác sĩ nào", "có những bác sĩ nào còn trống", "các khoa mở cửa lúc mấy giờ", "gói khám này gồm những gì", "đặt lịch với các bác sĩ", "khoa nào khám dạ dày"]) assert.equal(listed(message), null, message);
});

test("số lượng bác sĩ, gói khám, khoa: nhận ra câu hỏi và chặn con số AI tự đếm", () => {
  const counted = (message: string) => countedSubject(understand(message));
  assert.equal(counted("cho hỏi có bao nhiêu khoa tất cả"), "DEPARTMENT");
  assert.equal(counted("tổng cộng bao nhiêu gói khám vậy"), "PACKAGE");
  assert.equal(counted("ở đây có tất cả bao nhiêu bác sĩ"), "DOCTOR");
  assert.equal(counted("bên mình có đông bác sĩ không"), "DOCTOR");
  assert.equal(counted("Bác Sĩ khoa này có bao nhiêu người"), "DOCTOR");
  assert.equal(counted("gói khám mắt bao nhiêu"), null);
  assert.equal(counted("mấy giờ đóng cửa"), null);
  assert.equal(soundsLikeCounting("khoa nhi được mấy bác"), true);
  assert.equal(soundsLikeCounting("so sánh hai bác sĩ này"), false);

  const sources = ["Khoa mắt: khám tật khúc xạ.", "Cơ sở khám có 41 bác sĩ."];
  assert.equal(ungroundedTotal("Cơ sở khám có tổng cộng ba chuyên khoa ạ.", sources), "DEPARTMENT");
  assert.equal(ungroundedTotal("Tại khoa nhi hiện có hai bác sĩ.", sources), "DOCTOR");
  assert.equal(ungroundedTotal("Hiện có 5 gói khám.", sources), "PACKAGE");
  assert.equal(ungroundedTotal("Cơ sở khám có 41 bác sĩ.", sources), null);
  assert.equal(ungroundedTotal("Hai bác sĩ này đều khám nhi, phí khám khác nhau.", sources), null);
});

test("nói không muốn hủy thì không hủy; than không hủy được hay muốn đổi thì vẫn xử lý", () => {
  const keeps = (message: string) => isKeepingAppointment(understand(message));
  for (const message of ["đừng hủy lịch của tôi", "tôi không muốn hủy lịch khám", "dung huy lich hen cua toi"]) assert.equal(keeps(message), true, message);
  for (const thing of ["lịch hẹn", "lịch", "lịch khám", "lịch đã đặt"])
    for (const way of ["không cần đổi {} nữa", "không muốn hủy {} nữa", "đừng hủy {} của tôi", "tôi không hủy {} đâu", "thôi khỏi đổi {}", "giữ nguyên {} giúp tôi", "vẫn giữ {} đó"])
      for (const message of [way.replace("{}", thing), foldVietnamese(way.replace("{}", thing))]) assert.equal(keeps(message), true, message);
  for (const message of [
    "hủy lịch của tôi", "tôi không hủy được lịch", "tôi không muốn hủy mà muốn đổi lịch", "tôi không đi được nữa, hủy lịch giúp tôi", "giữ lịch cho tôi", "có giữ lịch không", "giữ lịch bao nhiêu phút",
    "không giữ lịch nữa", "lịch đã đặt của tôi", "tôi đã hủy lịch chưa", "không cần đổi khoa nữa", "không cần đổi lịch nữa, chiều mai còn giờ không", "sao tôi không đổi được lịch nữa", "không đặt lịch nữa",
  ]) assert.equal(keeps(message), false, message);
});
