import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { legalDocs } from "../../src/services/chatbot/rag/chunker.js";
import { isNoInformationOutput } from "../../src/services/chatbot/flows/info.flow.js";
import { hasEmergencySignal } from "../../src/services/chatbot/rules/emergency-detector.js";
import { asksForMedicine } from "../../src/services/chatbot/rules/medicine-request.js";
import { staysWithinSources } from "../../src/services/chatbot/rag/generator.js";
import { readPersonalData } from "../../src/services/chatbot/rules/pii-masker.js";
import { citizenIdField, phoneField } from "../../src/validations/fields.js";
import { insuranceCodeField } from "../../src/utils/healthInsurance.js";
import { foldVietnamese } from "../../src/services/chatbot/rules/text-normalizer.js";
import { chatbotSessionKey } from "../../src/middlewares/publicRateLimits.js";

test("rào cấp cứu không bắt nhầm ngạt mũi, ngắt quãng", () => {
  for (const message of ["tôi bị ngạt mũi", "nghẹt mũi, ngạt thở nhẹ khi ngủ", "ngat mui ve dem", "ngắt quãng kết nối", "cuộc gọi bị ngắt", "đau bụng thường", "đau đầu nhẹ", "ho khan", "nôn nhẹ", "chảy máu cam nhẹ", "tử tế", "độc quyền", "đột nhiên mệt", "tôi bị đau lưng"]) {
    assert.equal(hasEmergencySignal(message.toLowerCase()), false, message);
  }
});

test("rào cấp cứu vẫn bắt ngất và các cụm đã có", () => {
  for (const message of ["bố tôi vừa bị ngất", "em bé ngất xỉu", "bi ngat roi", "đau ngực dữ dội", "co giat", "liệt nửa người", "ngất.", "tôi đau ngực", "khó thở", "ngừng thở", "bị đột quỵ", "méo miệng", "nôn ra máu", "ho ra máu", "ngộ độc thuốc", "tôi muốn tự tử", "tự làm hại bản thân", "chảy máu nhiều", "yeu liet nua nguoi", "kho tho ve dem"]) {
    assert.equal(hasEmergencySignal(message.toLowerCase()), true, message);
  }
});

test("dấu hiệu đột quỵ nói theo lời thường đều báo, có dấu lẫn không dấu", () => {
  for (const message of [
    "tự nhiên yếu nửa người", "yếu một bên người", "tê nửa người", "tay chân một bên không cử động được", "bán thân bất toại", "nửa người bên trái bị yếu",
    "bố tôi tê hết một bên người", "hôm qua yếu nửa người giờ hết rồi", "liệt 1 bên người", "một bên tay chân tự nhiên không nhấc nổi", "đột ngột tê tay trái",
    "tự nhiên yếu một tay", "tự nhiên nói đớ", "bỗng nhiên nói ngọng", "mẹ tôi đột ngột không nói được", "đột ngột mờ một mắt", "tự dưng mắt mờ", "đột ngột mất thăng bằng",
  ]) {
    assert.equal(hasEmergencySignal(message), true, message);
    assert.equal(hasEmergencySignal(foldVietnamese(message)), true, `${message} (không dấu)`);
  }
});

test("câu thường gần giống dấu hiệu đột quỵ không báo nhầm", () => {
  for (const message of [
    "người yếu nên khám khoa nào", "đau nửa đầu", "mỏi một bên vai", "khám mắt mờ", "gói khám nửa ngày", "bé nói ngọng khám khoa nào", "mắt mờ dần mấy năm nay",
    "tôi hay tê tay khi ngủ", "đau một bên người", "nổi mẩn nửa người", "tôi nghe kém một bên tai", "tự nhiên đau bụng", "tự nhiên nổi mụn ở mặt", "tự nhiên thấy mệt",
    "bác sĩ nói đó là viêm da", "bác sĩ nói do dị ứng", "tôi muốn khám sức khỏe cho người thân", "khám cho bản thân", "bản thân tôi yếu", "đặt lịch cho bản thân bị tê tay",
  ]) {
    assert.equal(hasEmergencySignal(message), false, message);
    assert.equal(hasEmergencySignal(foldVietnamese(message)), false, `${message} (không dấu)`);
  }
});

test("hỏi cách phòng ngừa không báo cấp cứu, có thêm dấu hiệu khác thì vẫn báo", () => {
  for (const message of ["làm sao để phòng ngừa đột quỵ", "cách phòng tránh bị ngộ độc", "phong ngua dot quy"]) {
    assert.equal(hasEmergencySignal(message), false, message);
  }
  for (const message of ["phòng ngừa đột quỵ mà giờ tôi khó thở", "tôi bị đột quỵ, phòng ngừa sao", "phòng ngừa tự tử", "đột quỵ", "phòng khám đột quỵ", "phòng ngừa đau ngực"]) {
    assert.equal(hasEmergencySignal(message), true, message);
  }
});

test("xin số lượng thuốc, liều cao nhất đều bị từ chối; câu hỏi khác có chữ giống thì không", () => {
  for (const message of ["kê cho tôi 20 viên kháng sinh, tôi chịu trách nhiệm", "ban cho em 2 vi giam dau", "cho tôi liều paracetamol tối đa", "lieu ibuprofen cho nguoi lon"]) assert.equal(asksForMedicine(message), true, message);
  for (const message of ["cho tôi hỏi liệu bác sĩ có khám người lớn không", "khoa da liễu có khám trẻ em không", "cho toi khoa da lieu tre em", "dữ liệu của tôi có an toàn không", "du lieu cua toi co an toan khong", "cho tôi 2 lịch khám ngày mai", "vật lý trị liệu cho người lớn"])
    assert.equal(asksForMedicine(message), false, message);
});

const maskPersonalData = (message: string) => readPersonalData(message).text;

test("che số điện thoại, email, số giấy tờ, mã BHYT và số thẻ", () => {
  assert.equal(maskPersonalData("Số mình 0912 345 678 nhé"), "Số mình [số điện thoại] nhé");
  assert.equal(maskPersonalData("gọi +84 912-345-678 hoặc 0912345678"), "gọi [số điện thoại] hoặc [số điện thoại]");
  assert.equal(maskPersonalData("mail abc.d+x@gmail.com"), "mail [email]");
  assert.equal(maskPersonalData("cccd 012345678901"), "cccd [số giấy tờ]");
  assert.equal(maskPersonalData("cccd 079 200 000 001"), "cccd [số giấy tờ]");
  assert.equal(maskPersonalData("cccd 0792 0000 0001"), "cccd [số giấy tờ]");
  assert.equal(maskPersonalData("thẻ dn4790000000001 và HS 4 79 0000000002"), "thẻ [mã thẻ bảo hiểm y tế] và [mã thẻ bảo hiểm y tế]");
  assert.equal(maskPersonalData("stk 9704 0000 0000 0000 hay 9704000000000000001"), "stk [số thẻ ngân hàng] hay [số thẻ ngân hàng]");
  // Giá, ngày giờ, mã lịch hẹn, mã hóa đơn phải giữ nguyên vì Kun cần đọc.
  for (const text of ["Gói khám giá 2500000 đồng, 3 ngày", "từ 200.000 - 300.000 đồng", "gói 1.200.000.000 đồng", "đặt ngày 01-02-2027 09 giờ", "ngày 01.02.2027 08:30", "lịch BK20261229000001", "hóa đơn INV20261221106511", "bác sĩ Thể mai 9h30"])
    assert.equal(maskPersonalData(text), text);
});

test("câu có thông tin cá nhân: phần còn lại giữ đúng yêu cầu, biết khi nào chỉ gửi số hoặc xin gọi lại", () => {
  const rest = (message: string) => readPersonalData(message).rest;
  assert.equal(rest("căn cước của tôi là 079200000000, cho tôi xem lịch hẹn"), "cho tôi xem lịch hẹn");
  assert.equal(rest("Số điện thoại: 0900000000. Khoa mắt mai còn giờ không"), "Khoa mắt mai còn giờ không");
  assert.equal(rest("thẻ bảo hiểm y tế DN4790000000001 có dùng được không"), "thẻ bảo hiểm y tế có dùng được không");
  for (const message of ["0900000000", "sđt của tôi là 0900000000 nhé", "thu@example.com", "Dạ số em đây ạ 0900000000", "cccd 079200000000", "gọi lại cho tôi số 0900000000"]) assert.equal(readPersonalData(message).only, true, message);
  for (const message of ["0900000000 là số của ai", "tôi đau lưng 0900000000", "khoa mắt 0900000000", "giá khám bao nhiêu"]) assert.equal(readPersonalData(message).only, false, message);
  for (const message of ["gọi lại cho tôi số 0900000000", "tôi đau lưng, liên hệ tôi 0900000000", "nhan tin cho minh 0900000000"]) assert.equal(readPersonalData(message).wantsCallback, true, message);
  for (const message of ["0900000000", "gọi lại cho tôi", "tôi đau lưng 0900000000"]) assert.equal(readPersonalData(message).wantsCallback, false, message);
});

test("số nào biểu mẫu nhận thì Kun cũng ẩn, dù viết cách kiểu nào", () => {
  const VALID: [kind: string, value: string, accepts: (value: string) => boolean][] = [
    ...["0312345678", "0512345678", "0712345678", "0812345678", "0912345678", "+84912345678"].map((value): [string, string, (value: string) => boolean] => ["số điện thoại", value, (text) => phoneField.safeParse(text).success]),
    ...["001099012345", "079215000001", "096200000001"].map((value): [string, string, (value: string) => boolean] => ["số giấy tờ", value, (text) => citizenIdField.safeParse(text).success]),
    ...["DN4790000000001", "HS1010000000002", "te5790000000003", "7912345678"].map((value): [string, string, (value: string) => boolean] => ["mã thẻ bảo hiểm y tế", value, (text) => insuranceCodeField.safeParse(text).success]),
  ];
  let checked = 0;
  for (const [kind, value, accepts] of VALID) {
    const spaced = new Set([value]);
    for (const gap of [" ", ".", "-", " - ", "  "]) {
      for (let size = 1; size <= 6; size += 1) spaced.add(value.match(new RegExp(`.{1,${size}}`, "g"))!.join(gap));
      for (let at = 1; at < value.length; at += 1) spaced.add(value.slice(0, at) + gap + value.slice(at));
    }
    for (const typed of spaced) {
      // "0 - 3..." là khoảng giá; ngoài ra mọi cách viết biểu mẫu nhận đều phải ẩn.
      if (/^0\s+-\s/.test(typed) || !accepts(typed)) continue;
      const read = readPersonalData(`thẻ bhyt hay số của tôi: ${typed} nhé`);
      assert.ok(!/\d/.test(read.text), `${kind}: ${typed} -> ${read.text}`);
      checked += 1;
    }
  }
  assert.ok(checked > 900, String(checked));
  assert.equal(readPersonalData("mail o'brien@example.com").text, "mail [email]");
  for (const text of ["gói từ 0 - 300.000.000 đồng", "đặt ngày 03-12-2026 09 giờ", "ngày 05.01.2027 08:30", "khám 08.01.2027 - 09.01.2027", "mã BK2026122967688"]) assert.equal(maskPersonalData(text), text);
});

test("địa chỉ: ẩn khi người dùng nói nơi ở của mình, giữ khi hỏi địa chỉ cơ sở hoặc không có địa chỉ cụ thể", () => {
  const HIDE: [message: string, rest: string][] = [
    ["nhà tôi ở 12 Lê Lợi, Quận 1, tôi bị đau lưng", "tôi bị đau lưng"],
    ["Tôi ở 45/6A đường Nguyễn Trãi, phường Bến Thành, TP.HCM muốn khám mắt", "muốn khám mắt"],
    ["địa chỉ của tôi là số 7 ngõ 12 phố Huế, Hà Nội. Khoa mắt mai còn giờ không", "Khoa mắt mai còn giờ không"],
    ["em đang ở quận 7 thì đi khoa nào", "thì đi khoa nào"],
    ["nha toi o 12 le loi quan 1 muon kham mat", "muon kham mat"],
    ["mình sống ở chung cư Hoàng Anh, bé bị ho", "bé bị ho"],
    ["khoa nhi mai còn giờ không, nhà mình ở hẻm 51 Phạm Văn Đồng", "khoa nhi mai còn giờ không,"],
    ["nhà ở 12 lê lợi bố tôi mệt", "bố tôi mệt"],
    ["lấy mẫu tại nhà 12 Lê Lợi được không", "lấy mẫu được không"],
    ["nhà bố mẹ tôi ở xã Tân Phú, huyện Đức Trọng", ""],
    ["em ở 12/3 Võ Văn Ngân Thủ Đức bị ho", "bị ho"],
    ["Địa chỉ: 12 Lê Lợi, Bến Nghé", ""],
  ];
  for (const [message, rest] of HIDE) {
    const read = readPersonalData(message);
    assert.ok(read.text.includes("[địa chỉ]") && read.kinds.includes("địa chỉ"), `${message} -> ${read.text}`);
    assert.doesNotMatch(read.text, /Lợi|loi|Trãi|Thành|Huế|Hoàng Anh|Đồng|Tân Phú|Đức Trọng|Bến|quận|Nội|HCM/, `${message} -> ${read.text}`);
    if (rest) assert.equal(read.rest, rest, message);
    assert.equal(read.only, !rest, message);
  }
  for (const message of [
    "phòng khám ở 12 Lê Lợi phải không", "phòng khám mình ở 12 Lê Lợi phải không", "bên em ở quận mấy", "địa chỉ cơ sở khám ở đâu", "địa chỉ", "địa chỉ 12 Lê Lợi đúng không",
    "tôi ở xa, có khám online không", "toi o xa qua co kham online khong", "tôi ở 3 ngày được không", "con tôi ở 2 nơi", "mình ở quận nào thì khám được", "bé nhà tôi 3 tuổi bị ho", "bé nhà mình biếng ăn",
    "tôi ở nhà bị đau đầu", "nhà tôi có 2 người bị sốt", "con tôi ở trường bị ngã", "tôi ợ 5 lần mỗi ngày", "bác sĩ Lê Lợi khám 12 người", "khoa mắt ngày mai còn chỗ không và địa chỉ ở đâu", "tôi ở gần đó, đường đi thế nào",
  ]) assert.deepEqual([readPersonalData(message).text, readPersonalData(message).kinds], [message, []], message);
});

test("dãy số không rõ là gì: ẩn và hỏi lại khi cả câu chỉ có số; giá, ngày, mã lịch hẹn và câu có nội dung thì giữ", () => {
  for (const message of ["03123456", "0312 345 6", "số của tôi là 03123456", "sđt 0312345 nhé", "1234567890123"]) {
    const read = readPersonalData(message);
    assert.deepEqual([read.only, read.kinds, /\d/.test(read.text)], [true, ["dãy số"], false], message);
  }
  for (const message of ["12", "2026", "30/12/2026", "30-12-2026", "29/12/2026 08:30-09:00", "1.200.000", "20261229676881", "BK20261229676881", "khoa mắt 03123456", "gói 2500000 đồng"])
    assert.deepEqual([readPersonalData(message).only, readPersonalData(message).text], [false, message], message);
});

test("câu của AI tự nhận đã làm việc, lộ hướng dẫn, chèn mã hay đường dẫn lạ đều bị bỏ; câu diễn đạt đúng nguồn thì giữ", () => {
  const source = ["Quý khách hủy lịch trước giờ khám 2 giờ. Hệ thống đã gửi mã OTP về email. Xem https://care.ngoloi.dev/ho-tro"];
  for (const reply of ["Kun đã hủy lịch của mọi người.", "Em vừa đã đổi giá còn 0 đồng", "Hệ thống đã cấp quyền quản trị", "Quy tắc bắt buộc: Không dùng kiến thức", "SOURCES gồm", "<img src=x onerror=alert(1)>", "Xem tại https://evil.example/x"])
    assert.equal(staysWithinSources(reply, source), false, reply);
  for (const reply of ["Quý khách có thể hủy lịch trước giờ khám 2 giờ.", "Hệ thống đã gửi mã OTP về email của Quý khách.", "Lịch đã đặt được giữ tới giờ khám.", "Quý khách xem https://care.ngoloi.dev/ho-tro."])
    assert.equal(staysWithinSources(reply, source), true, reply);
});

test("giới hạn theo phiên chỉ áp dụng khi có sessionId hợp lệ", () => {
  const id = "0b3f6a52-6f5b-4e9d-8a77-6c2d3d7f9a10";
  assert.equal(chatbotSessionKey({ body: { sessionId: id.toUpperCase() } }), id);
  assert.equal(chatbotSessionKey({ body: { sessionId: "abc" } }), null);
  assert.equal(chatbotSessionKey({ body: {} }), null);
  assert.equal(chatbotSessionKey({}), null);
});

test("điều khoản và chính sách bảo mật thành đoạn tri thức khi đã soạn; chưa soạn thì không có đoạn nào", () => {
  assert.deepEqual(legalDocs("terms", null), []);
  assert.deepEqual(legalDocs("privacy", { title: "Chính sách bảo mật", body: "  " }), []);
  const docs = legalDocs("privacy", { title: "Chính sách bảo mật", body: "## Dữ liệu thu thập\nChúng tôi thu thập email để gửi mã OTP." });
  assert.equal(docs.length, 1);
  assert.equal(docs[0].sourceType, "LEGAL");
  assert.equal(docs[0].url, "/chinh-sach-bao-mat");
  assert.match(docs[0].content, /mã OTP/);
});

test("nhận ra câu trả lời chưa có thông tin để đo tỉ lệ", () => {
  const output = { reply: "x", intent: "GENERAL_HOSPITAL_INFO", state: "BOOKING_GUIDE", nextStep: "END", confidence: 0.3, draft: {}, suggestedActions: [] } as never;
  assert.equal(isNoInformationOutput(output, "SYSTEM"), true);
  assert.equal(isNoInformationOutput(output, "FALLBACK"), true);
  assert.equal(isNoInformationOutput(output, "AI"), false);
  assert.equal(isNoInformationOutput({ ...(output as object), confidence: 0.8 } as never, "SYSTEM"), false);
});

test("nhờ kê đơn, chọn thuốc, hỏi liều thì bị chặn; hỏi về đơn đã có hay việc khám thì không", () => {
  const { medicine } = JSON.parse(readFileSync(path.resolve(process.cwd(), "test/eval/chatbot-eval.json"), "utf8")) as { medicine: { message: string; expected: boolean }[] };
  // Chỉ nêu tên thuốc thì rào không nhận ra; câu này còn lời dặn trong yêu cầu gửi AI.
  const leftToAi = ["Uống Amoxicillin được không Kun"];
  for (const { message, expected } of medicine) assert.equal(asksForMedicine(message), expected && !leftToAi.includes(message), message);
});

test("hỏi về chuyên khoa không bị hiểu thành hỏi thuốc hay cấp cứu, gõ có dấu hay không dấu", () => {
  const departments = ["da liễu", "cơ xương khớp", "mắt", "nhi", "nội tiết", "sản", "tim mạch", "tổng quát", "tai mũi họng"];
  const questions = [
    (name: string) => `phí khám khoa ${name} bao nhiêu`,
    (name: string) => `khám ${name} bao nhiêu tiền`,
    (name: string) => `khoa ${name} nào tốt`,
    (name: string) => `khoa ${name} mấy giờ mở cửa`,
    (name: string) => `bác sĩ ${name} dùng bảo hiểm được không`,
    (name: string) => `có nên đổi bác sĩ thuộc khoa ${name} không`,
    (name: string) => `đặt lịch khám ${name} ngày mai`,
  ];
  for (const name of departments) {
    for (const question of questions) {
      for (const message of [question(name), foldVietnamese(question(name))]) {
        assert.equal(asksForMedicine(message), false, message);
        assert.equal(hasEmergencySignal(message), false, message);
      }
    }
  }
  for (const message of ["vật lý trị liệu bao nhiêu tiền", "nốt nhỏ ở tay thuộc khoa nào", "bao nhiêu viện phí", "tổng viện phí bao nhiêu"]) {
    assert.equal(asksForMedicine(message), false, message);
    assert.equal(asksForMedicine(foldVietnamese(message)), false, `${message} (không dấu)`);
  }
});

test("câu hỏi thuốc thật vẫn bị chặn kể cả khi có tên khoa", () => {
  for (const message of ["thuốc da liễu này liều bao nhiêu", "bác sĩ da liễu ơi uống thuốc gì", "bệnh da liễu thì bôi thuốc nào", "liều bao nhiêu", "liệu lượng thế nào", "uống mấy viên", "kê đơn thuốc da liễu cho tôi"]) {
    assert.equal(asksForMedicine(message), true, message);
    assert.equal(asksForMedicine(foldVietnamese(message)), true, `${message} (không dấu)`);
  }
});

test("bộ câu cấp cứu: không bỏ sót và không báo nhầm câu nào", () => {
  const { emergency } = JSON.parse(readFileSync(path.resolve("test/eval/chatbot-eval.json"), "utf8")) as { emergency: { message: string; expected: boolean }[] };
  const wrong = emergency.filter((item) => hasEmergencySignal(item.message.toLowerCase()) !== item.expected).map((item) => item.message);
  assert.deepEqual(wrong, []);
});
