import assert from "node:assert/strict";
import test from "node:test";
import { isKeepingChoice, readChange } from "../../src/services/chatbot/language/change-request.js";
import { readNames } from "../../src/services/chatbot/language/name-reader.js";
import { department, doctor, packages } from "../support/kunCatalog.js";
import { foldVietnamese } from "../../src/services/chatbot/rules/text-normalizer.js";

// Đổi lựa chọn bằng lời: ghép nhiều cách nói với từng mục, viết đủ dấu và không dấu, đều phải ra đúng thao tác của nút bấm.
const catalog = { department, doctor, package: packages };
const draft = { departmentId: "Khoa nhi", doctorId: "Phan Thị Thể", packageId: "Gói khám mắt" };
const read = (say: string, choosing = true, time = false) => readChange(say, readNames(say, catalog), draft, time, choosing);

const THINGS: [string, string, string | undefined][] = [
  ["khoa", "VIEW_DEPARTMENTS", "Khoa nhi"], ["chuyên khoa", "VIEW_DEPARTMENTS", "Khoa nhi"], ["bác sĩ", "CHANGE_DOCTOR", "Phan Thị Thể"], ["bs", "CHANGE_DOCTOR", "Phan Thị Thể"],
  ["gói khám", "VIEW_PACKAGES", "Gói khám mắt"], ["gói", "VIEW_PACKAGES", "Gói khám mắt"], ["ngày", "CHANGE_DATE", undefined], ["giờ", "CHANGE_DATE", undefined],
];
const WAYS = [
  "{} khác", "tôi muốn chọn {} khác", "chọn {} khác đi", "cho tôi xem {} khác", "đổi {}", "đổi {} khác đi", "đổi sang {} khác", "thôi, đổi {} đi", "còn {} nào khác không",
  "có {} khác không ạ", "không phải {} này", "tôi không muốn {} này nữa", "em muốn đổi {} ạ", "chọn lại {}", "đổi ý rồi, chọn {} khác", "không chọn {} này, chọn {} khác", "k muốn {} này", "bỏ chọn {}", "hủy chọn {}", "nhầm {} rồi", "tôi chọn nhầm {}", "sai {} rồi", "xóa {} đã chọn", "quay lại chọn {}", "xem các {} khác", "Kun ơi cho mình {} khác nhé",
];

test("mọi cách xin đổi khoa, bác sĩ, gói, ngày, giờ đều ra đúng thao tác, kể cả không dấu", () => {
  const missed: string[] = [];
  for (const [thing, action, leftId] of THINGS)
    for (const way of WAYS)
      for (const say of [way.replaceAll("{}", thing), foldVietnamese(way.replaceAll("{}", thing))]) {
        const got = read(say);
        if (got?.action?.type !== action || got.leftId !== leftId) missed.push(`${say} → ${got?.action?.type ?? "không hiểu"}`);
      }
  assert.deepEqual(missed, []);
});

test("nói tên cụ thể: bỏ tên đó hoặc đổi sang tên đó", () => {
  const drop: [string, string, string][] = [
    ["không khám khoa nhi nữa", "VIEW_DEPARTMENTS", "Khoa nhi"], ["khoa khác ngoài khoa nhi", "VIEW_DEPARTMENTS", "Khoa nhi"], ["bỏ khoa nhi đi", "VIEW_DEPARTMENTS", "Khoa nhi"],
    ["không phải bác sĩ Thể", "CHANGE_DOCTOR", "Phan Thị Thể"], ["tôi không muốn khám bác sĩ Thể nữa", "CHANGE_DOCTOR", "Phan Thị Thể"],
  ];
  for (const [say, action, leftId] of drop) assert.deepEqual([read(say)?.action?.type, read(say)?.leftId], [action, leftId], say);
  const go: [string, string, string][] = [
    ["đổi sang khoa mắt", "SELECT_DEPARTMENT", "Khoa mắt"], ["doi sang khoa san", "SELECT_DEPARTMENT", "Khoa sản"], ["chuyển qua khoa tim mạch giúp tôi", "SELECT_DEPARTMENT", "Khoa tim mạch"],
    ["đổi sang bác sĩ Phượng", "SELECT_DOCTOR", "Hoàng Ngọc Phượng"], ["ý tôi là khoa mắt", "SELECT_DEPARTMENT", "Khoa mắt"], ["không, khoa mắt", "SELECT_DEPARTMENT", "Khoa mắt"],
    ["tôi nói khoa mắt mà", "SELECT_DEPARTMENT", "Khoa mắt"], ["khoa mắt chứ không phải khoa nhi", "SELECT_DEPARTMENT", "Khoa mắt"], ["không phải khoa nhi mà là khoa mắt", "SELECT_DEPARTMENT", "Khoa mắt"],
  ];
  for (const [say, action, id] of go) {
    const got = read(say)?.action;
    assert.equal(got?.type, action, say);
    assert.ok(Object.values(got?.payload ?? {}).includes(id), say);
  }
});

test("kèm lý do vẫn đổi; hỏi giờ trống của bác sĩ khác thì chỉ bỏ bác sĩ cũ", () => {
  assert.equal(read("khoa này đông quá, cho tôi khoa khác")?.action?.type, "VIEW_DEPARTMENTS");
  for (const say of ["đổi người khác", "bác sĩ này không hợp, đổi người khác", "còn ai khác không"]) assert.equal(read(say)?.action?.type, "CHANGE_DOCTOR", say);
  assert.deepEqual(read("bác sĩ khác mai còn giờ không", true, true), { leftId: "Phan Thị Thể" });
});

test("xin giữ nguyên: nhiều cách nói, có dấu và không dấu; câu có hỏi thêm hoặc nhắc nơi khác thì không phải", () => {
  const keeps = (say: string) => isKeepingChoice(say, readNames(say, catalog), draft);
  for (const thing of ["khoa", "chuyên khoa", "bác sĩ", "gói", "ngày", "giờ"])
    for (const way of ["không cần đổi {} nữa", "tôi không muốn đổi {}", "thôi khỏi đổi {}", "đừng đổi {} nhé", "giữ nguyên {} này", "vẫn {} này", "cứ {} đó đi", "không đổi {} nữa đâu"])
      for (const say of [way.replace("{}", thing), foldVietnamese(way.replace("{}", thing))]) assert.ok(keeps(say), say);
  for (const say of ["giữ nguyên", "thôi không đổi nữa", "giữ nguyên bác sĩ Thể", "vẫn khám khoa nhi", "không đổi khoa nhi nữa"]) assert.ok(keeps(say), say);
  for (const say of [
    "tôi không muốn đổi khoa, chiều mai còn giờ không", "khoa nhi vẫn còn giờ không", "cứ khoa mắt đi", "đổi khoa", "khoa khác", "tôi không muốn đổi lịch nữa", "không cần đổi lịch hẹn nữa",
    "giữ lịch bao nhiêu phút", "không khám khoa nhi nữa", "không phải khoa này", "không", "tôi vẫn bị đau đầu", "đừng hủy lịch của tôi",
  ]) assert.ok(!keeps(say), say);
});

test("không nhầm: muốn giữ nguyên, hỏi thông tin, đổi lịch hẹn đã đặt, việc khác", () => {
  for (const say of [
    "không cần đổi khoa nữa", "tôi không muốn đổi bác sĩ", "đổi lịch hẹn", "đổi lịch khám sang thứ năm", "đổi lịch có mất phí không", "tôi có thể đổi lịch mấy lần", "nút đổi mật khẩu",
    "chuyên khoa", "chuyen khoa", "xem chuyên khoa", "hai gói khám khác nhau thế nào", "bác sĩ khác gì nhau", "cho tôi xem hóa đơn của người khác", "bỏ lịch hẹn giúp tôi", "đặt lịch cho người khác", "đổi khoa răng", "đổi sang bác sĩ Bình", "có khoa mắt không", "không", "khoa mắt còn giờ không", "khoa mat con gio khong", "bác sĩ Phượng còn giờ không", "khoa mắt còn chỗ không", "bác sĩ Phượng có rảnh không", "đổi sang khoa mắt còn giờ không",  "thôi", "tôi có thể đặt lịch cho người khác không", "khoa mắt và khoa nhi", "xóa tài khoản", "hủy lịch hẹn", "khoa mắt mai còn giờ không", "bác sĩ Thể còn lịch không",
    "đổi bác sĩ có mất phí không", "thông tin của tôi có bị bán cho bên khác không", "nốt ruồi đổi màu có nên đi khám không", "điều khoản thay đổi thì tôi có được báo không",
  ]) assert.equal(read(say), null, say);
  // Chưa ở bước chọn giờ thì "đổi giờ khám" là đổi lịch hẹn đã đặt.
  assert.equal(readChange("đổi giờ khám", [], draft, false, false), null);
  assert.equal(readChange("giờ khác", [], {}, false, false), null);
});
