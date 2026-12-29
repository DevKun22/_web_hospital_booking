import { readFileSync, writeFileSync } from "node:fs";
import ChatbotService from "../../src/services/chatbot/chatbot.service.js";
import ChatbotContextService from "../../src/services/chatbot/chatbot.context.js";
import SiteSettingsService from "../../src/services/siteSettings.service.js";
import geminiAdapter from "../../src/services/chatbot/ai/gemini.adapter.js";
import { department, doctor, packages } from "../support/kunCatalog.js";
import { assert, dateOnly, futureDate, prisma, test } from "./support/context.js";

// Bộ câu thử lớn cho Kun: ghép mẫu câu với tên khoa, bác sĩ, gói (đúng, sai âm, sai dấu, không dấu, trùng, không có, ngày sai, nhiều tên).
// Mỗi câu chạy hai lần: khi AI không trả lời được, và khi AI trả lời như thường gặp. Hai lần đều phải ra cùng một kết quả đúng.
// KUN_OUT=<tệp>: ghi thêm kết quả từng câu của toàn bộ test/eval/chatbot-eval.json để so hai phiên bản.

for (const key of ["GEMINI_API_KEY", "FIREBASE_API_KEY", "API_KEY"]) process.env[key] = "";

type Output = Awaited<ReturnType<typeof ChatbotService.handleMessage>>;
type Expect = { slots: string } | { ask: string } | { many: number } | { unknown: true } | { several: string[] } | { badDate: string } | { says: string[]; not?: string[]; slotsOf?: string } | { list: "departments" | "doctors" | "packages"; without?: string } | { asksDay: true };
type Case = { group: string; /** Các câu nói trước trong cùng cuộc trò chuyện. */ before?: string[]; say: string; expect: Expect; ai: Record<string, unknown> };

const cases: Case[] = [];
const add = (group: string, templates: string[], names: [string, Expect][], entity: string | null, operation = "SEARCH_SLOT") => {
  for (const [name, expect] of names)
    for (const template of templates)
      cases.push({ group, say: template.replace("{}", name), expect, ai: { operation, confidence: 0.95, entities: entity ? { [entity]: name.replace(/^(khoa|hoa|bác sĩ|bs|bác|cô|thầy|bac si|bac) /i, "") } : {} } });
};
const slots = (name: string): Expect => ({ slots: name });
const askBack = (name: string): Expect => ({ ask: name });

const ASK = ["ngày mai {} có lịch khám không", "{} mai còn giờ không", "mai {} còn chỗ không", "sáng mai {} còn trống không", "{} chiều mai có khám không ạ"];
const PLAIN = ["ngay mai {} co lich kham khong", "{} mai con gio khong"];

add("Khoa nói đúng", ASK, department.map(({ name }) => [/^khoa/i.test(name) ? name.toLowerCase() : `khoa ${name.toLowerCase()}`, slots(name)]), "departmentName");
add("Khoa gọi tắt", ASK, [["khoa tim", slots("Khoa tim mạch")], ["khoa xương khớp", slots("Khoa cơ xương khớp")], ["khoa tai", slots("Tai mũi họng")], ["khoa nội", slots("Khoa nội tiết")], ["khoa họng", slots("Tai mũi họng")]], "departmentName");
add("Khoa không dấu", PLAIN, [["khoa tim mach", slots("Khoa tim mạch")], ["khoa da lieu", slots("Da liễu")], ["khoa mat", slots("Khoa mắt")], ["khoa nhi", slots("Khoa nhi")], ["khoa tai mui hong", slots("Tai mũi họng")], ["khoa san", slots("Khoa sản")]], "departmentName");
add("Khoa sai dấu, vẫn chắc", ASK, [["khoa da liểu", slots("Da liễu")], ["khoa tim mach", slots("Khoa tim mạch")]], "departmentName");
add("Khoa nghe nhầm", ASK, [["hoa tiêm", askBack("Khoa tim mạch")], ["khoa tiêm", askBack("Khoa tim mạch")], ["khoa mặt", askBack("Khoa mắt")], ["khoa mắc", askBack("Khoa mắt")], ["khoa da niễu", askBack("Da liễu")], ["khoa xảng", askBack("Khoa sản")], ["hoa mắt", slots("Khoa mắt")]], "departmentName");
add("Khoa không có", ASK, [["khoa răng", { unknown: true }], ["khoa thần kinh", { unknown: true }], ["khoa ung bướu", { unknown: true }]], "departmentName");
add("Hai khoa", ASK, [["khoa mắt và khoa nhi", { several: ["Khoa mắt", "Khoa nhi"] }], ["khoa sản và nhi", { several: ["Khoa sản", "Khoa nhi"] }], ["khoa tim hay khoa nội tiết", { several: ["Khoa tim mạch", "Khoa nội tiết"] }]], "departmentName");

add("Bác sĩ nói đúng", ASK, [["bác sĩ Thể", slots("Phan Thị Thể")], ["bác sĩ Phan Thị Thể", slots("Phan Thị Thể")], ["bs Phượng", slots("Hoàng Ngọc Phượng")], ["bác sĩ Đạt", slots("Võ Hữu Đạt")], ["bác sĩ Quốc Bảo", slots("Lê Quốc Bảo")], ["bác sĩ Mai", slots("Trần Thị Mai")], ["bác sĩ Đức Thành", slots("Vũ Đức Thành")]], "doctorName");
add("Gọi bác, cô, thầy", ASK, [["bác Thể", slots("Phan Thị Thể")], ["cô Phượng", slots("Hoàng Ngọc Phượng")], ["bác Đạt", slots("Võ Hữu Đạt")], ["cô Kim Lan", slots("Hồ Kim Lan")], ["thầy Huy", slots("Đỗ Quang Huy")]], "doctorName");
add("Bác sĩ nghe nhầm", ASK, [["bác the", askBack("Phan Thị Thể")], ["bác sĩ thễ", askBack("Phan Thị Thể")], ["bác sĩ Tuấng", askBack("Đặng Thanh Tuấn")]], "doctorName");
add("Bác sĩ trùng tên", ASK, [["bác sĩ Hùng", { many: 4 }], ["bác Hùng", { many: 4 }], ["bác sĩ Minh Hùng", { many: 2 }], ["cô Lan", { many: 2 }], ["bác sĩ Lan", { many: 2 }]], "doctorName");
add("Trùng tên nhưng nói rõ khoa", ASK, [["bác sĩ Hùng khoa nhi", slots("Trần Minh Hùng")], ["bác sĩ Lan khoa sản", slots("Phạm Bích Lan")]], "doctorName");
add("Bác sĩ không có", ASK, [["bác sĩ Bình", { unknown: true }], ["bác sĩ Cường", { unknown: true }]], "doctorName");
add("Bác sĩ của khoa", ASK, [["bác sĩ da liễu", slots("Da liễu")], ["bác sĩ tim mạch", slots("Khoa tim mạch")]], "departmentName");
add("Ngày không có thật", ["{} có lịch không", "{} còn giờ không"], [["khoa tim ngày 35/12", { badDate: "35/12" }], ["khoa nhi ngày 31 tháng 2", { badDate: "31/2" }], ["bác sĩ Thể ngày 32/1", { badDate: "32/1" }]], null);

add("Không nói ngày", ["{} còn lịch không", "{} còn chỗ không", "{} có rảnh không"], [["khoa mắt", slots("Khoa mắt")], ["bác sĩ Thể", slots("Phan Thị Thể")], ["cô Phượng", slots("Hoàng Ngọc Phượng")], ["hoa tiêm", askBack("Khoa tim mạch")], ["bác sĩ Hùng", { many: 4 }], ["khoa răng", { unknown: true }]], null);

// Dấu viết lẫn lộn, viết tắt, chỉ gọi tên: phải ra đúng người hoặc hỏi lại, không lặng lẽ đưa lịch của mọi bác sĩ.
const MIXED = ["{} có lịch trống không", "{} mai còn giờ không", "mai {} con cho khong"];
add("Viết dấu lẫn lộn", MIXED, [["Bac the", askBack("Phan Thị Thể")], ["bac Thể", slots("Phan Thị Thể")], ["co Phượng", slots("Hoàng Ngọc Phượng")], ["bác sĩ phuong", slots("Hoàng Ngọc Phượng")], ["khoa mat", slots("Khoa mắt")], ["khoa tim mach", slots("Khoa tim mạch")], ["bac hung", { many: 4 }]], null);
add("Viết tắt", MIXED, [["bacsi Thể", slots("Phan Thị Thể")], ["bác sỹ Thể", slots("Phan Thị Thể")], ["bsi Phượng", slots("Hoàng Ngọc Phượng")], ["dr Thể", slots("Phan Thị Thể")]], null);
add("Chỉ gọi tên", MIXED, [["Thể", askBack("Phan Thị Thể")], ["chị Phượng", askBack("Hoàng Ngọc Phượng")]], null);
add("Gọi người không có", MIXED, [["bác Bình", { unknown: true }], ["bac Bình", { unknown: true }], ["cô Bình", { unknown: true }]], null);
add("Chỉ là lời tả", ["{} mai còn giờ không"], [["bác sĩ giỏi", { says: ["chưa lọc được theo “bác sĩ giỏi”"] }]], null);

// Một câu nhiều ý: trả lời đủ từng ý, số liệu lấy từ danh mục.
const many = (say: string, expect: Expect, operation = "SEARCH_SLOT", entities: Record<string, unknown> = {}) => cases.push({ group: "Nhiều ý", say, expect, ai: { operation, confidence: 0.95, entities } });
many("bác Thể mai còn giờ không, khám bao nhiêu tiền", { says: ["200.000"], slotsOf: "Phan Thị Thể" });
many("bac the mai con gio khong, kham bao nhieu tien", askBack("Phan Thị Thể"));
many("khoa mắt mai còn chỗ không và phí khám bao nhiêu", { says: ["Khoa mắt", "200.000"], slotsOf: "Khoa mắt" });
many("khoa mắt ngày mai còn chỗ không và địa chỉ ở đâu", { says: ["12 Đường Thử"], slotsOf: "Khoa mắt" });
many("khoa nhi mai còn chỗ không, mấy giờ mở cửa", { says: ["7h đến 17h"], slotsOf: "Khoa nhi" });
many("bác sĩ Thể mai còn giờ không, có bảo hiểm y tế không", { says: ["bảo hiểm y tế"], slotsOf: "Phan Thị Thể" });
many("so sánh giá khám bác sĩ Thể và bác sĩ Phượng", { says: ["Phan Thị Thể", "Hoàng Ngọc Phượng", "200.000"] }, "ASK_INFORMATION");
many("bác sĩ Thể với bác sĩ Đạt ai khám rẻ hơn, giá bao nhiêu", { says: ["Phan Thị Thể", "Võ Hữu Đạt"] }, "ASK_INFORMATION");
many("khám bác sĩ Thể bao nhiêu tiền", { says: ["Phan Thị Thể là 200.000"] }, "ASK_INFORMATION");
many("phí khám khoa mắt bao nhiêu", { says: ["tại Khoa mắt là 200.000"] }, "ASK_INFORMATION");
many("tôi bị đau lưng, mai còn lịch không", { says: ["Khoa cơ xương khớp"], slotsOf: "Khoa cơ xương khớp" }, "SEARCH_SLOT", { symptoms: ["đau lưng"] });

many("mai khoa mắt và khoa nhi còn giờ không", { says: ["• Khoa mắt còn", "• Khoa nhi còn"] });
many("bác sĩ Thể và bác sĩ Đạt mai còn giờ không", { says: ["Phan Thị Thể còn", "Võ Hữu Đạt còn"] });

// Nhiều lượt: câu mới có gọi tên thì theo câu mới; không gọi tên thì giữ nơi đã chọn; "đúng rồi" là đồng ý với điều Kun vừa hỏi.
const talk = (before: string[], say: string, expect: Expect) => cases.push({ group: "Nhiều lượt", before, say, expect, ai: { operation: "SEARCH_SLOT", confidence: 0.95, entities: {} } });
talk(["khoa mắt mai còn giờ không"], "khoa nhi mai còn giờ không", slots("Khoa nhi"));
talk(["khoa mắt mai còn giờ không"], "chiều mai còn giờ không", slots("Khoa mắt"));
talk(["khoa mắt mai còn giờ không"], "hoa tiêm mai còn giờ không", askBack("Khoa tim mạch"));
talk(["khoa mắt mai còn giờ không"], "khoa răng mai còn giờ không", { unknown: true });
talk(["khoa mắt mai còn giờ không"], "bác sĩ Hùng mai còn giờ không", { many: 4 });
talk(["ngày mai hoa tiêm có lịch không"], "đúng rồi", slots("Khoa tim mạch"));
talk(["ngày mai bác the có lịch không"], "vâng", slots("Phan Thị Thể"));
talk(["ngày mai hoa tiêm có lịch không"], "khoa nhi mai còn giờ không", slots("Khoa nhi"));
talk(["bác sĩ Hùng mai có lịch không"], "bác sĩ Trần Minh Hùng mai có lịch không", slots("Trần Minh Hùng"));
talk(["khoa tim ngày 35/12 có lịch không"], "ngày mai có lịch không", slots("Khoa tim mạch"));

// Đổi lựa chọn giữa chừng. AI giả cố tình hiểu thành "tìm giờ trống" như đã gặp thật: Kun vẫn phải đổi, không giữ nơi cũ.
const change = (before: string[], say: string, expect: Expect) => cases.push({ group: "Đổi lựa chọn", before, say, expect, ai: { operation: "SEARCH_SLOT", confidence: 0.95, entities: {} } });
const NHI = ["khoa nhi mai còn giờ không"], THE = ["bác Thể mai còn giờ không"];
for (const say of ["Khoa khac", "Tôi muốn chọn khoa khác", "đổi khoa", "không phải khoa này", "không khám khoa nhi nữa", "khoa khác ngoài khoa nhi", "khoa này đông quá, cho tôi khoa khác", "còn khoa nào khác không"]) change(NHI, say, { list: "departments", without: "Khoa nhi" });
for (const say of ["Khoa khac", "Tôi muốn chọn khoa khác"]) change(["Bac the co lich không", "đúng rồi", "Chọn bác sĩ khác"], say, { list: "departments", without: "Khoa nhi" });
for (const say of ["Chọn bác sĩ khác", "bac si khac", "đổi bác sĩ", "không phải bác sĩ Thể", "tôi không muốn bác sĩ này nữa"]) change(THE, say, { list: "doctors", without: "Phan Thị Thể" });
for (const say of ["xem ngày khác", "gio khac", "đổi giờ khám", "thôi chọn ngày khác"]) change(THE, say, { asksDay: true });
change(THE, "đổi sang bác sĩ Phượng", slots("Hoàng Ngọc Phượng"));
change(THE, "bác sĩ khác mai còn giờ không", slots("Khoa nhi"));
change(NHI, "đổi sang khoa mắt", { says: ["Khoa mắt"] });
change(NHI, "đổi sang khoa mắt mai còn giờ không", slots("Khoa mắt"));
change([...NHI, "khoa khác"], "khoa mắt", { says: ["Khoa mắt"] });
change([...NHI, "khoa khác"], "khoa tim mach nhé", { says: ["Khoa tim mạch"] });
change([...THE, "bác sĩ khác"], "bác sĩ Trần Minh Hùng", slots("Trần Minh Hùng"));
// Đang ở nơi khác mà hỏi giờ của nơi mới: phải đưa giờ, không chỉ chọn nơi.
const ELSEWHERE = [["khoa mắt mai còn giờ không"], ["đổi sang khoa mắt"], ["gói khám mắt giá bao nhiêu"], ["bác Thể còn giờ không", "bác sĩ khác"]];
for (const before of ELSEWHERE)
  for (const [say, name] of [["khoa sản còn giờ không", "Khoa sản"], ["khoa san con cho khong", "Khoa sản"], ["đổi sang khoa sản còn giờ không", "Khoa sản"], ["bác sĩ Tuấn còn giờ không", "Đặng Thanh Tuấn"], ["cô Mai có rảnh không", "Trần Thị Mai"]]) change(before, say, slots(name));
change([...NHI, "đổi sang khoa răng"], "khoa này đông quá, cho tôi khoa khác", { list: "departments", without: "Khoa nhi" });
for (const say of ["không cần đổi khoa nữa", "giu nguyen khoa nay", "thôi không đổi nữa"]) change(NHI, say, { says: ["giữ nguyên Khoa nhi"] });
for (const say of ["không cần đổi lịch hẹn nữa", "thoi khoi huy lich", "giữ nguyên lịch đã đặt giúp tôi"]) for (const before of [NHI, [...THE, "bác sĩ khác"]]) change(before, say, { says: ["lịch hẹn của Quý khách vẫn giữ nguyên"] });
change([...NHI, "không cần đổi lịch hẹn nữa"], "chiều mai còn giờ không", slots("Khoa nhi"));
change(THE, "vẫn bác sĩ Thể", { says: ["giữ nguyên Khoa nhi, bác sĩ Phan Thị Thể"] });
change(["gói khám mắt giá bao nhiêu"], "không cần đổi khoa nữa", { says: ["Kun giữ nguyên"] });
change([...NHI, "không cần đổi khoa nữa"], "chiều mai còn giờ không", slots("Khoa nhi"));
change([...NHI, "đổi sang khoa răng"], "chiều mai còn giờ không", slots("Khoa nhi"));
change(["đổi sang khoa sản", "bác sĩ khác"], "đổi ngày", { asksDay: true });
change([...NHI, "khoa khác"], "khoa mắt còn giờ không", slots("Khoa mắt"));
change(NHI, "tôi không muốn đổi khoa, chiều mai còn giờ không", slots("Khoa nhi"));
for (const say of ["nhầm khoa rồi", "sai khoa roi", "hủy chọn khoa"]) change(NHI, say, { list: "departments", without: "Khoa nhi" });
for (const say of ["ý tôi là khoa mắt", "khoa mắt chứ không phải khoa nhi"]) change(NHI, say, { says: ["Khoa mắt"] });
change(THE, "đổi người khác", { list: "doctors", without: "Phan Thị Thể" });
change(NHI, "đổi sang khoa răng", { unknown: true });
change(NHI, "đổi sang hoa tiêm", askBack("Khoa tim mạch"));
change(THE, "đổi sang bác sĩ Hùng", { many: 4 });
change(["gói khám mắt"], "gói khác", { list: "packages" });
change(NHI, "chuyển khoa", { says: ["Kun đã bỏ Khoa nhi", "Tai mũi họng", "Da liễu"] });
change(THE, "bác sĩ khác", { says: ["Kun đã bỏ bác sĩ Phan Thị Thể", "của Khoa nhi"] });
change(["bác sĩ Lan khoa sản mai còn giờ không"], "bác sĩ khác", { says: ["Khoa sản hiện chỉ có bác sĩ Phạm Bích Lan"] });
change([], "có khoa khác không", { list: "departments" });

const inDepartment = (name: string, id: string) => doctor.some((item) => item.name === name && item.departmentId === id);
const judge = (out: Output, expect: Expect): boolean => {
  const groups = (out.results ?? []) as { type: string; items: Record<string, unknown>[] }[];
  const of = (type: string) => groups.find((group) => group.type === type)?.items ?? [];
  const labels = (out.suggestedActions ?? []).map((action) => action.label);
  if ("slots" in expect) return of("slots").length > 0 && out.reply.includes(expect.slots.replace(/^Khoa /, "")) && of("slots").every((slot) => slot.doctorName === expect.slots || slot.departmentName === expect.slots || inDepartment(String(slot.doctorName), expect.slots));
  if ("ask" in expect) return !of("slots").length && out.reply.includes(expect.ask) && out.reply.includes("phải không") && labels.some((label) => label.startsWith("Đúng"));
  if ("many" in expect) return !of("slots").length && of("doctors").length === expect.many;
  if ("unknown" in expect) return !of("slots").length && /chưa tìm thấy “/.test(out.reply);
  if ("says" in expect) return expect.says.every((text) => out.reply.includes(text)) && (!expect.slotsOf || (of("slots").length > 0 && of("slots").every((slot) => slot.doctorName === expect.slotsOf || slot.departmentName === expect.slotsOf)));
  // Đổi lựa chọn: đưa danh sách để chọn lại, không đưa giờ trống của nơi cũ, không mời lại mục vừa bỏ.
  if ("list" in expect) return of(expect.list).length > 0 && !of("slots").length && !(expect.without && JSON.stringify([out.results, labels]).includes(expect.without));
  if ("asksDay" in expect) return !of("slots").length && out.reply.includes("ngày nào");
  if ("several" in expect) return expect.several.every((name) => labels.includes(name) || out.reply.includes(name));
  return out.reply.includes(expect.badDate) && !of("slots").length;
};

const seedCatalog = async () => {
  const ids = new Map<string, string>();
  for (const [index, { name }] of department.entries()) ids.set(name, (await prisma.department.create({ data: { name, slug: `kun-khoa-${index}`, triageDescription: name.includes("xương khớp") ? "đau lưng, đau khớp, đau vai" : undefined } })).id);
  for (const [index, item] of doctor.entries()) {
    const user = await prisma.user.create({ data: { fullName: item.name, email: `kun-bs-${index}@example.test`, phone: `09220000${String(index).padStart(2, "0")}`, role: "DOCTOR", password: "x" } });
    const profile = await prisma.doctorProfile.create({ data: { userId: user.id, departmentId: ids.get(item.departmentId)!, slug: `kun-bs-${index}`, consultationFee: 200_000 } });
    await prisma.doctorTimeSlot.createMany({
      data: [1, 2, 3].flatMap((day) => [["08:00", "08:30"], ["14:00", "14:30"]].map(([startTime, endTime]) => ({ doctorId: profile.id, date: dateOnly(futureDate(day)), startTime, endTime }))),
    });
  }
  for (const [index, { name }] of packages.entries()) await prisma.package.create({ data: { name, slug: `kun-goi-${index}`, basePrice: 500_000 } });
  const site = await SiteSettingsService.get();
  await prisma.appSetting.updateMany({ where: { scope: "SITE" }, data: { value: { ...(site.value as object), address: "12 Đường Thử", workingHours: "Thứ 2 - Thứ 7 từ 7h đến 17h" } } });
  ChatbotContextService.invalidate();
};

test("bộ câu thử lớn: tên rõ thì trả lời ngay, gần giống hoặc trùng thì hỏi lại, không có thì nói rõ; AI hỏng vẫn đúng", { timeout: 300_000 }, async () => {
  await seedCatalog();
  const original = geminiAdapter.generateReply.bind(geminiAdapter);
  const wrong: string[] = [];
  const score = new Map<string, [number, number, number]>();
  let calls = 0;
  try {
    for (const mode of ["không AI", "có AI"] as const) {
      for (const item of cases) {
        geminiAdapter.generateReply = async () => {
          calls += 1;
          if (mode === "không AI") throw new Error("AI tạm ngừng");
          return JSON.stringify(item.ai);
        };
        const before = calls;
        let sessionId: string | undefined;
        for (const message of item.before ?? []) sessionId = (await ChatbotService.handleMessage({ message, sessionId })).sessionId;
        const out = await ChatbotService.handleMessage({ message: item.say, sessionId });
        // Đã gọi rõ tên và chỉ hỏi giờ trống, giá: đọc thẳng từ dữ liệu, không được chờ AI.
        if (item.group === "Nhiều ý" && calls > before && /^(bác|khoa|khám bác|phí khám)/i.test(item.say) && !item.say.includes("sao")) wrong.push(`[${mode}] vẫn gọi AI | ${item.say}`);
        const row = score.get(item.group) ?? [0, 0, 0];
        row[2] += mode === "có AI" ? 1 : 0;
        if (judge(out, item.expect)) row[mode === "có AI" ? 1 : 0] += 1;
        else wrong.push(`[${mode}] ${item.group} | ${[...(item.before ?? []), item.say].join(" → ")} | ${out.reply.slice(0, 110)}`);
        score.set(item.group, row);
      }
    }
    if (process.env.KUN_OUT) {
      const data = JSON.parse(readFileSync("test/eval/chatbot-eval.json", "utf8"));
      const messages: string[] = [...data.situations, ...data.unseen.situations].flatMap((group) => group.cases.map((item: { message: string }) => item.message));
      messages.push(...[...data.medicine, ...data.emergency, ...data.retrieval, ...data.symptoms.groups.flatMap((group: { cases: unknown[] }) => group.cases)].map((item) => item.message ?? item.query));
      geminiAdapter.generateReply = async () => { throw new Error("AI tạm ngừng"); };
      const rows: Record<string, unknown> = {};
      for (const message of new Set(messages.filter(Boolean))) {
        const out = await ChatbotService.handleMessage({ message });
        rows[message] = { source: out.source, state: out.state, intent: out.intent, reply: out.reply.slice(0, 160) };
      }
      writeFileSync(process.env.KUN_OUT, JSON.stringify({ calls, total: cases.length, score: Object.fromEntries(score), wrong, rows }, null, 1));
    }
  } finally {
    geminiAdapter.generateReply = original;
  }
  assert.deepEqual(wrong, [], `${wrong.length}/${cases.length * 2} câu sai`);
});
