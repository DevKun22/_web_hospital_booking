import assert from "node:assert/strict";
import test from "node:test";
import { isSaid, isVagueSymptom, isYes, readNames, soundOf, withoutNames, type NameCatalog } from "../../src/services/chatbot/language/name-reader.js";
import { department, doctor, packages } from "../support/kunCatalog.js";
import { impossibleDate } from "../../src/services/chatbot/nlu/datetime.parser.js";

const catalog: NameCatalog = { department, doctor, package: packages };
const read = (message: string) => readNames(message, catalog).map(({ kind, status, items }) => [kind, status, items.map((item) => item.name).join(", ")].join(" | "));

test("các âm hay lẫn đọc như nhau, âm khác hẳn thì không", () => {
  for (const [a, b] of [["khoa", "hoa"], ["tiêm", "tim"], ["trâu", "châu"], ["sản", "xảng"], ["da", "gia"], ["da", "ra"], ["liễu", "niễu"], ["mắt", "mắc"]]) assert.equal(soundOf(a), soundOf(b), `${a}/${b}`);
  for (const [a, b] of [["nhi", "ni"], ["tim", "tin"], ["mắt", "răng"], ["nội", "ngoại"]]) assert.notEqual(soundOf(a), soundOf(b), `${a}/${b}`);
});

test("đọc tên theo chữ người dùng nói: rõ, gần giống, trùng, lạ", () => {
  const hung = "Trần Minh Hùng, Bùi Văn Hùng, Huỳnh Xuân Hùng, Nguyễn Minh Hùng";
  for (const [message, ...expected] of [
    ["ngày mai hoa tiêm có lịch không", "department | NEAR | Khoa tim mạch"],
    ["mai khoa mặt còn giờ không", "department | NEAR | Khoa mắt"],
    ["ngày mai khoa da liểu có lịch không", "department | CLEAR | Da liễu"],
    ["mai da niễu còn giờ không", "department | NEAR | Da liễu"],
    ["khoa tim mai có lịch không", "department | CLEAR | Khoa tim mạch"],
    ["khoa tổng hợp mai có lịch không", "department | NEAR | Khoa tổng quát"],
    ["mai khoa răng có lịch không", "department | UNKNOWN | "],
    ["mai khoa mắt và khoa nhi còn giờ không", "department | CLEAR | Khoa mắt", "department | CLEAR | Khoa nhi"],
    ["mai khoa mắt và nhi còn giờ không", "department | CLEAR | Khoa mắt", "department | CLEAR | Khoa nhi"],
    ["Ngày mai bác the có lich kham không", "doctor | NEAR | Phan Thị Thể"],
    ["mai bác Thể có lịch không", "doctor | CLEAR | Phan Thị Thể"],
    ["bác sĩ thễ mai còn giờ không", "doctor | NEAR | Phan Thị Thể"],
    ["mai bac the co lich khong", "doctor | NEAR | Phan Thị Thể"],
    ["mai cô Phượng có khám không", "doctor | CLEAR | Hoàng Ngọc Phượng"],
    ["bác sĩ Hùng mai có lịch không", `doctor | MANY | ${hung}`],
    ["bác sĩ Minh Hùng mai có lịch không", "doctor | MANY | Trần Minh Hùng, Nguyễn Minh Hùng"],
    ["bác sĩ Hùng khoa nhi mai có lịch không", "doctor | CLEAR | Trần Minh Hùng", "department | CLEAR | Khoa nhi"],
    ["bác sĩ Mai có lịch không", "doctor | CLEAR | Trần Thị Mai"],
    ["bac si Vo Huu Dat mai co lich khong", "doctor | CLEAR | Võ Hữu Đạt"],
    ["Phan Thị Thể mai có lịch không", "doctor | CLEAR | Phan Thị Thể"],
    ["bác sĩ Bình mai có lịch không", "doctor | UNKNOWN | "],
    ["bác sĩ da liễu mai có lịch không", "department | CLEAR | Da liễu"],
    ["bác sĩ tim mạch nhiều kinh nghiệm nhất", "department | CLEAR | Khoa tim mạch"],
    ["gói khám tin mạch giá bao nhiêu"],
    ["gói khám tổng quát giá bao nhiêu", "package | MANY | Gói khám tổng quát cơ bản, Gói khám sức khỏe tổng quát nâng cao"],
  ]) assert.deepEqual(read(message), expected, message);
});

test("câu không gọi tên ai thì không bị coi là gọi tên", () => {
  for (const message of [
    "ngày mai có lịch không", "sáng mai còn giờ khám không", "khoa sáng mai có lịch không", "khoa nào còn lịch ngày mai", "khoa này mai có lịch không", "khoa có lịch ngày mai không",
    "đổi sang khoa khác", "chọn gói khác đi", "bác sĩ nào rảnh ngày mai", "hóa đơn của tôi", "xem gói khám", "chiều thứ hai còn chỗ không",
    "bác đặt lịch giúp cháu", "bác muốn hủy lịch", "bác chỉ muốn hỏi giá", "bác sĩ bao nhiêu tuổi", "bác sĩ tuần sau có khám không", "bác có lịch mai không", "cô ơi mai còn giờ không", "bác sĩ được đánh giá cao nhất",
  ]) assert.deepEqual(read(message).filter((item) => !item.includes("UNKNOWN")), [], message);
});

test("bỏ tên khỏi câu để biết phần còn lại; tên AI đưa ra phải có trong câu", () => {
  const message = "Ngày mai bác the có lich kham không";
  assert.equal(withoutNames(message, readNames(message, catalog)).replace(/\s+/g, " "), "Ngày mai có lich kham không");
  assert.ok(isSaid("Phan Thị Thể", message));
  assert.ok(!isSaid("Lê Hoàng An", message));
});

test("ngày không có thật được nhận ra, số đo thì không", () => {
  assert.equal(impossibleDate("khoa tim ngày 35/12 có lịch không"), "35/12");
  assert.equal(impossibleDate("ngày 31 tháng 2 còn giờ không"), "31/2");
  for (const message of ["ngày 30/12 có lịch không", "huyết áp 90/60 khám khoa nào", "ngày mai có lịch không", "40-50 tuổi"]) assert.equal(impossibleDate(message), null, message);
});

test("chỉ nói đau mà không nói ở đâu thì hỏi thêm", () => {
  for (const message of ["tôi bị đau", "Mình thấy mệt quá", "em bị ốm", "đau quá"]) assert.ok(isVagueSymptom(message), message);
  for (const message of ["tôi bị đau bụng", "đau đầu", "bé bị ho", "mệt mỏi chán ăn cả tuần"]) assert.ok(!isVagueSymptom(message), message);
});

test("chỉ câu đồng ý trọn vẹn mới là đồng ý", () => {
  for (const message of ["đúng", "Đúng rồi", "vâng ạ", "ok", "phải rồi", "đúng rồi nhé"]) assert.ok(isYes(message), message);
  for (const message of ["không phải", "đúng nhưng ngày khác", "có lịch không", "đúng giờ nào"]) assert.ok(!isYes(message), message);
});
