import assert from "node:assert/strict";
import test from "node:test";
import { isYes, mentionOf, nearDepartmentInside, nearNames, soundOf } from "../../src/services/chatbot/language/near-names.js";

const departments = ["Da liễu", "Khoa cơ xương khớp", "Khoa mắt", "Khoa nhi", "Khoa nội tiết", "Khoa sản", "Khoa tim mạch", "Khoa tổng quát", "Tai mũi họng"];
const doctors = ["Nguyễn Văn Hùng", "Trần Minh Châu", "Lê Minh Trâu"];
const near = (message: string) => {
  const mention = mentionOf(message);
  if (!mention) return nearDepartmentInside(message, departments, (name) => name)?.items ?? null;
  return nearNames(mention.kind, mention.words, mention.kind === "doctor" ? doctors : departments, (name) => name);
};

test("các âm hay lẫn đọc như nhau, âm khác hẳn thì không", () => {
  for (const [a, b] of [["khoa", "hoa"], ["tiêm", "tim"], ["trâu", "châu"], ["sản", "xảng"], ["da", "gia"], ["da", "ra"], ["liễu", "niễu"], ["mắt", "mắc"]]) assert.equal(soundOf(a), soundOf(b), `${a}/${b}`);
  for (const [a, b] of [["nhi", "ni"], ["tim", "tin"], ["mắt", "răng"], ["nội", "ngoại"]]) assert.notEqual(soundOf(a), soundOf(b), `${a}/${b}`);
});

test("tên khoa nói nhầm: tìm đúng khoa nghe gần giống", () => {
  for (const [message, expected] of [
    ["ngày mai hoa tiêm có lịch không", ["Khoa tim mạch"]],
    ["ngày mai khoa tiêm có lịch không", ["Khoa tim mạch"]],
    ["mai khoa mặt còn giờ không", ["Khoa mắt"]],
    ["mai da niễu còn giờ không", ["Da liễu"]],
    ["khoa lội tiết mai có lịch không", ["Khoa nội tiết"]],
    ["mai khoa răng có lịch không", []],
    ["bác sĩ Minh Trâu mai có lịch không", ["Trần Minh Châu", "Lê Minh Trâu"]],
  ] as const) assert.deepEqual(near(message), expected, message);
});

test("câu không gọi tên khoa nào thì không bị coi là gọi nhầm", () => {
  for (const message of ["ngày mai có lịch không", "sáng mai còn giờ khám không", "khoa sáng mai có lịch không", "khoa nào còn lịch ngày mai", "khoa này mai có lịch không", "khoa có lịch ngày mai không", "đổi sang khoa khác", "chọn gói khác đi", "đổi sang bác sĩ khác", "bác sĩ nào rảnh ngày mai", "hóa đơn của tôi", "xem gói khám", "chiều thứ hai còn chỗ không"]) {
    const found = near(message);
    assert.ok(found === null, `${message}: ${JSON.stringify(mentionOf(message))}`);
  }
});

test("chỉ câu đồng ý trọn vẹn mới là đồng ý", () => {
  for (const message of ["đúng", "Đúng rồi", "vâng ạ", "ok", "phải rồi", "đúng rồi nhé"]) assert.ok(isYes(message), message);
  for (const message of ["không phải", "đúng nhưng ngày khác", "có lịch không", "đúng giờ nào"]) assert.ok(!isYes(message), message);
});
