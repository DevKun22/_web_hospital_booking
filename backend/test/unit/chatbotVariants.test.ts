import assert from "node:assert/strict";
import test from "node:test";
import { readNames, type NameCatalog, type NamedKind } from "../../src/services/chatbot/language/name-reader.js";
import { foldVietnamese } from "../../src/services/chatbot/rules/text-normalizer.js";
import { department, doctor, packages } from "../support/kunCatalog.js";

// Bộ thử tự sinh: máy ghép mọi tên trong danh mục với mẫu câu, rồi viết mỗi câu theo đủ các kiểu bỏ dấu và viết hoa.
// Điều phải luôn đúng: câu có gọi tên thì Kun thấy tên đó (hoặc hỏi lại), câu không gọi tên thì không tự gán cho ai.

const catalog: NameCatalog = { department, doctor, package: packages };
const lastWord = (name: string) => name.split(" ").at(-1)!;
/** Tám cách bỏ dấu của ba phần câu: chữ dẫn, tên, phần còn lại. */
const styles = [0, 1, 2, 3, 4, 5, 6, 7].map((bits) => [bits & 1, bits & 2, bits & 4].map(Boolean));
const bare = (text: string) => foldVietnamese(text);
const write = (parts: string[], style: boolean[]) => parts.map((part, index) => (style[index] ? bare(part) : part)).join(" ");

const RESTS = ["có lịch trống không", "mai còn giờ không", "khám hôm nào", "mai có khám không ạ", "chiều mai rảnh không", "còn chỗ không"];
const finds = (message: string, kind: NamedKind, wanted: string) =>
  readNames(message, catalog).some((mention) => mention.kind === kind && mention.items.some((item) => item.name === wanted));

test("gọi bác sĩ theo mọi cách viết đều được nhận ra", () => {
  const missed: string[] = [];
  let total = 0;
  for (const cue of ["bác sĩ", "bs", "bsi", "bác sỹ", "bacsi", "dr", "bác", "cô", "thầy"])
    for (const { name } of doctor)
      for (const rest of RESTS)
        for (const style of styles) {
          const title = ["bác", "cô", "thầy"].includes(cue);
          // "Co mai", "thay mai" không dấu là "có mai", "thấy mai"; tên viết thường không dấu thì không thể biết đó là người.
          if (title && cue !== "bác" && style[0] && (style[1] || !/[^a-zA-Z]/.test(lastWord(name)))) continue;
          // "Dat kham" không dấu là "đặt khám".
          if (name.endsWith("Đạt") && style[1] && rest.startsWith("khám")) continue;
          total += 1;
          const message = write([cue, lastWord(name), rest], style);
          if (!finds(message, "doctor", name)) missed.push(message);
        }
  assert.deepEqual(missed.slice(0, 25), [], `sót ${missed.length}/${total}: ${[...new Set(missed.map((item) => item.split(" ").slice(0, 3).join(" ")))].slice(0, 30)}`);
});

test("chỉ gọi tên, không có chữ dẫn: tên viết đúng dấu thì hỏi lại đúng người", () => {
  const missed: string[] = [];
  for (const { name } of doctor) {
    const given = lastWord(name);
    if (bare(given) === given.toLowerCase() || ["Bảo", "Đạt", "Thành"].includes(given)) continue;
    for (const message of [`${given} có lịch trống không`, `mai ${given} còn giờ không`, `chị ${given} có lịch không`, `lịch của ${given} còn chỗ không`]) if (!finds(message, "doctor", name)) missed.push(message);
  }
  assert.deepEqual(missed, []);
  // Có bốn bác sĩ Hùng, nói thêm khoa thì chỉ còn một.
  assert.deepEqual(readNames("anh Hùng khoa nhi còn lịch không", catalog).find((item) => item.kind === "doctor")?.items.map((item) => item.name), ["Trần Minh Hùng"]);
});

test("gọi khoa, gói khám theo mọi cách viết đều được nhận ra", () => {
  const missed: string[] = [];
  let total = 0;
  for (const { name } of department)
    for (const rest of RESTS)
      for (const style of styles) {
        total += 1;
        const message = write(["khoa", name.replace(/^Khoa /, "").toLowerCase(), rest], style);
        if (!finds(message, "department", name)) missed.push(message);
      }
  for (const { name } of packages)
    for (const rest of ["giá bao nhiêu", "gồm những gì", "mai còn chỗ không"])
      for (const style of styles) {
        total += 1;
        const message = write(["gói khám", name.replace(/^Gói khám /, "").toLowerCase(), rest], style);
        if (!finds(message, "package", name)) missed.push(message);
      }
  assert.deepEqual(missed.slice(0, 25), [], `sót ${missed.length}/${total}`);
});

test("gọi bác sĩ, khoa không có trong danh mục thì vẫn ghi nhận là chưa tìm thấy", () => {
  const silent: string[] = [];
  for (const cue of ["bác sĩ Bình", "bác Bình", "cô Bình", "bác sĩ Cường", "bác Cường", "khoa răng", "khoa thần kinh"])
    for (const rest of RESTS.filter((item) => !item.startsWith("khám")))
      for (const message of [`${cue} ${rest}`, `${bare(cue)} ${rest}`, `${cue} ${bare(rest)}`, bare(`${cue} ${rest}`)]) {
        if (bare(cue).startsWith("co ") && message.startsWith("co ")) continue;
        if (!readNames(message, catalog).some((mention) => mention.status === "UNKNOWN")) silent.push(message);
      }
  assert.deepEqual(silent, []);
});

test("câu không gọi tên ai: bỏ dấu kiểu nào cũng không gán cho bác sĩ hay khoa nào", () => {
  const wrong: string[] = [];
  for (const parts of [
    ["ngày mai", "có lịch", "không"], ["sáng mai", "còn giờ", "khám không"], ["có thể", "đặt lịch", "không"], ["bác", "có thể đặt lịch", "cho tôi không"],
    ["bác", "đặt lịch", "giúp cháu"], ["bác", "muốn hủy lịch", "ngày mai"], ["cô ơi", "có lịch", "không"], ["bác ơi", "mai còn giờ", "không"], ["thầy", "đặt lịch", "cho em"],
    ["có thể", "khám mai", "không"], ["cho tôi", "xem hóa đơn", "gần nhất"], ["khoa nào", "còn lịch", "ngày mai"], ["bác sĩ nào", "rảnh", "chiều mai"],
    ["tôi muốn", "đổi lịch hẹn", "sang tuần sau"], ["lịch hẹn", "sắp tới", "của tôi"], ["có", "đặt lịch", "được không"], ["tôi", "bị đau bụng", "từ hôm qua"],
    ["tên tôi là Phượng,", "mai còn lịch", "không"], ["bé Đạt nhà tôi", "mai khám còn lịch", "không"], ["cô", "có thể đặt lịch", "giúp cháu không"], ["bác sĩ", "có thể khám online", "không"], ["co giật", "thay đổi", "liên tục"], ["tôi bận tuần này,", "tuần sau còn lịch", "không"],
  ])
    for (const style of styles) {
      const message = write(parts, style);
      const named = readNames(message, catalog).filter((mention) => mention.items.length);
      if (named.length) wrong.push(`${message} → ${named.map((item) => `${item.heard}: ${item.items[0].name}`).join("; ")}`);
    }
  assert.deepEqual(wrong, []);
});
