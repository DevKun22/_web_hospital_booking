import { slotCardsOf } from "../../src/services/chatbot/flows/slot-cards.js";
import { buildDoctorResults, buildPackageResults, buildSlotResults } from "../../src/services/chatbot/flows/booking.builders.js";
import assert from "node:assert/strict";
import test from "node:test";

import { readDoctorCriteria } from "../../src/services/chatbot/language/doctor-filters.js";
import { nluResultSchema } from "../../src/services/chatbot/ai/nlu.schema.js";
import { CHAT_OPERATIONS } from "../../src/services/chatbot/chatbot.types.js";
import { startTimeOfPeriod } from "../../src/services/chatbot/chatbot.context.js";
import { decideSessionBinding } from "../../src/services/chatbot/chatbot.session.js";
import { preferredTimeReply } from "../../src/services/chatbot/flows/booking.builders.js";
import { capabilitiesOutput, emergencyOutput, resumeBookingAction, screenAction, screenNotFoundOutput, screenOutput } from "../../src/services/chatbot/flows/system.replies.js";
import { INTENT_SPECS, intentPromptSection, intentSpecOf } from "../../src/services/chatbot/intent/intent.spec.js";
import { parseVietnameseDateTime } from "../../src/services/chatbot/nlu/datetime.parser.js";
import { bookingScheduleDoc } from "../../src/services/chatbot/rag/chunker.js";
import { numbersAreGrounded } from "../../src/services/chatbot/rag/generator.js";
import { SCREEN_KEYS, subjectOf } from "../../src/services/chatbot/language/lexicon.js";
import { decide, settleDoctorOrSlot, understand } from "../../src/services/chatbot/language/understand.js";
import { hasEmergencySignal } from "../../src/services/chatbot/rules/emergency-detector.js";
import type { ChatbotContext } from "../../src/services/chatbot/chatbot.context.js";

// 2026-11-25 là thứ tư.
const TODAY = "2026-11-25";

test("ngày giờ tiếng Việt: các cách nói thường gặp", () => {
  const cases: [string, ReturnType<typeof parseVietnameseDateTime>][] = [
    ["ngày mai", { date: "2026-11-26" }],
    ["ngày kia", { date: "2026-11-27" }],
    ["hôm nay còn lịch không", { date: TODAY }],
    ["thứ hai tuần sau", { date: "2026-11-30" }],
    ["chủ nhật tuần sau", { date: "2026-12-06" }],
    ["thứ năm", { date: "2026-11-26" }],
    ["9 giờ sáng", { preferredTime: "09:00", timePeriod: "MORNING" }],
    ["9h", { preferredTime: "09:00", timePeriod: "MORNING" }],
    ["9h30", { preferredTime: "09:30", timePeriod: "MORNING" }],
    ["9 giờ rưỡi", { preferredTime: "09:30", timePeriod: "MORNING" }],
    ["2 giờ chiều mai", { date: "2026-11-26", preferredTime: "14:00", timePeriod: "AFTERNOON" }],
    ["buổi chiều", { timePeriod: "AFTERNOON" }],
    ["sáng mai", { date: "2026-11-26", timePeriod: "MORNING" }],
    ["tối mai 7h", { date: "2026-11-26", preferredTime: "19:00", timePeriod: "EVENING" }],
    ["chiều nay 14:30", { date: TODAY, preferredTime: "14:30", timePeriod: "AFTERNOON" }],
    ["ngày 3 tháng 12", { date: "2026-12-03" }],
    ["thu 6 tuan toi 8h30 sang", { date: "2026-12-04", preferredTime: "08:30", timePeriod: "MORNING" }],
  ];
  for (const [message, expected] of cases) assert.deepEqual(parseVietnameseDateTime(message, TODAY), expected, message);
});

test("ngày giờ: không bắt nhầm tên người, mã lịch, chữ 'sang'", () => {
  assert.deepEqual(parseVietnameseDateTime("bác sĩ Mai khám khoa nào", TODAY), {});
  assert.deepEqual(parseVietnameseDateTime("tra cứu BK20261124123456", TODAY), {});
  // "đổi sang" không phải buổi sáng.
  assert.equal(parseVietnameseDateTime("đổi sang thứ năm", TODAY).timePeriod, undefined);
  // Ngày đã qua trong năm, không nêu năm: hiểu là năm sau.
  assert.equal(parseVietnameseDateTime("20/11", TODAY).date, "2027-11-20");
  assert.deepEqual(parseVietnameseDateTime("31/02", TODAY), {});
});

test("đặc tả ý định phủ đủ mọi thao tác và lời nhắc AI dựng từ đó", () => {
  const specified = new Set(INTENT_SPECS.map((spec) => spec.operation));
  for (const operation of CHAT_OPERATIONS) {
    assert.ok(specified.has(operation), operation);
    assert.ok(intentPromptSection().includes(`- ${operation}:`), operation);
  }
  assert.equal(INTENT_SPECS.length, CHAT_OPERATIONS.length);
  // Thao tác thay đổi dữ liệu và xem lịch cá nhân luôn cần đăng nhập.
  for (const spec of INTENT_SPECS) if (spec.mutates || spec.handler === "APPOINTMENT") assert.equal(spec.requiresAuth, true, spec.operation);
  assert.equal(intentSpecOf("CANCEL_APPOINTMENT").handler, "APPOINTMENT");
  assert.equal(intentSpecOf("ASK_POLICY").handler, "INFO");
});

test("xin nút: có trong từ điển thì đưa đúng nút, cần đăng nhập thì mời đăng nhập, không có thì nói thẳng", () => {
  for (const key of SCREEN_KEYS) {
    const [action] = screenOutput({}, [key], true).suggestedActions;
    assert.ok(action, key);
    const guest = screenAction(key, false);
    assert.equal(guest?.type === "LOGIN_REQUIRED", key === "LOGIN" || Boolean(subjectOf(key).signIn), key);
  }
  assert.deepEqual(screenAction("INVOICE", true)?.payload, { kind: "invoice", web: "/tai-khoan/hoa-don", app: "/invoices" });
  assert.equal(screenAction("INVOICE", false)?.payload.next, "/tai-khoan/hoa-don");
  assert.ok(screenOutput({}, ["LOGIN"], true).suggestedActions.every((action) => action.type !== "LOGIN_REQUIRED"));
  const missing = screenNotFoundOutput({}, []);
  assert.match(missing.reply, /không tìm thấy/);
  assert.ok(missing.suggestedActions.some((action) => action.type === "CONTACT_STAFF"));
  // Lời giới thiệu mời khách đăng nhập thì nút phải đứng đầu, không bị cắt vì giới hạn số nút.
  assert.equal(capabilitiesOutput({}).suggestedActions[0].type, "LOGIN_REQUIRED");
  assert.ok(capabilitiesOutput({}, true).suggestedActions.every((action) => action.type !== "LOGIN_REQUIRED"));
});

test("AI chọn màn không có trong từ điển thì bị bỏ", () => {
  const screenOf = (screen: string) => nluResultSchema.parse({ operation: "OPEN_SCREEN", entities: { screen }, confidence: 0.9 }).entities.screen;
  assert.equal(screenOf("INVOICE"), "INVOICE");
  assert.equal(screenOf("VIDEO_CALL"), null);
});

test("kết quả AI: giờ sai dạng bị bỏ, thao tác lạ thành UNKNOWN, có thao tác thứ hai", () => {
  const parsed = nluResultSchema.parse({
    operation: "LAM_GI_DO",
    secondaryOperation: "START_BOOKING",
    entities: { preferredTime: "25:99", date: "ngày mai", appointmentRef: "lịch ngày mai" },
    confidence: 0.9,
  });
  assert.equal(parsed.operation, "UNKNOWN");
  assert.equal(parsed.secondaryOperation, "START_BOOKING");
  assert.equal(parsed.entities.preferredTime, null);
  assert.equal(parsed.entities.date, null);
  assert.equal(parsed.entities.appointmentRef, "lịch ngày mai");
});

test("gắn phiên với tài khoản: chống cố định phiên và lẫn ngữ cảnh giữa tài khoản", () => {
  const future = new Date(Date.now() + 3_600_000);
  const past = new Date(Date.now() - 1000);
  const guest = { userId: null, expiresAt: future, isActive: true };
  const owned = { userId: "user-a", expiresAt: future, isActive: true };
  assert.equal(decideSessionBinding(null, null), "CREATE");
  assert.equal(decideSessionBinding({ ...guest, expiresAt: past }, null), "CREATE");
  assert.equal(decideSessionBinding({ ...guest, isActive: false }, { userId: "user-a" }), "CREATE");
  assert.equal(decideSessionBinding(guest, null), "REUSE");
  assert.equal(decideSessionBinding(guest, { userId: "user-a" }), "ROTATE_ON_LOGIN");
  assert.equal(decideSessionBinding(owned, { userId: "user-a" }), "REUSE");
  // Mã phiên của người khác không phải bằng chứng danh tính: tài khoản khác hoặc khách đều nhận phiên mới.
  assert.equal(decideSessionBinding(owned, { userId: "user-b" }), "DETACH");
  assert.equal(decideSessionBinding(owned, null), "DETACH");
});

test("đường lùi khi không có AI: chỉ bắt yêu cầu rõ về lịch của chính mình", () => {
  const operation = (message: string) => decide(understand(message))?.operation ?? null;
  assert.equal(operation("hủy lịch hẹn giúp tôi"), "CANCEL_APPOINTMENT");
  assert.equal(operation("tôi muốn đổi lịch khám"), "RESCHEDULE_APPOINTMENT");
  assert.equal(operation("xem lịch hẹn của tôi"), "LOOKUP_APPOINTMENT");
  // Câu hỏi quy định chung đi kho tri thức.
  assert.equal(operation("hủy lịch trước bao lâu"), null);
  assert.equal(operation("đổi lịch có mất phí không"), null);
  assert.equal(operation("gói khám tổng quát giá bao nhiêu"), null);
  // Việc thay đổi lịch không bao giờ được làm ngay chỉ bằng quy tắc.
  assert.equal(decide(understand("hủy lịch hẹn"))?.sure, false);
});

test("kiểm số liệu câu trả lời RAG", () => {
  const source = ["Gói Tim Mạch giá 1.250.000 đồng. Giờ làm việc 07:00–17:00. Hotline 1900 1234."];
  assert.equal(numbersAreGrounded("Gói này giá 1.250.000 đồng, mở cửa từ 07:00.", source), true);
  assert.equal(numbersAreGrounded("Gói này giá 1.300.000 đồng.", source), false);
  assert.equal(numbersAreGrounded("Bạn gọi 1900 1234 nhé.", source), true);
  assert.equal(numbersAreGrounded("Mở cửa đến 20:00.", source), false);

  // Số một chữ số đi với đơn vị (giờ khóa hủy, giờ mở cửa) cũng phải có trong nguồn; số đứng riêng thì không kiểm.
  const policy = ["Người khám tự hủy lịch được cho đến 2 giờ trước giờ khám. Giờ làm việc 7:00–17:00."];
  assert.equal(numbersAreGrounded("Bạn tự hủy được trước 2 giờ.", policy), true);
  assert.equal(numbersAreGrounded("Bạn tự hủy được trước 3 giờ.", policy), false);
  assert.equal(numbersAreGrounded("Mở cửa lúc 7h.", policy), true);
  assert.equal(numbersAreGrounded("Mở cửa lúc 8h.", policy), false);
  assert.equal(numbersAreGrounded("Mở cửa từ 07:00.", policy), true);
  assert.equal(numbersAreGrounded("Có 2 cách đặt lịch.", policy), true);
});

test("cấp cứu: luôn có 115, kèm số của cơ sở khi có; sửa lỗi ranh giới chữ", () => {
  const withHotline = emergencyOutput({}, "1900 9999");
  assert.match(withHotline.reply, /115/);
  assert.match(withHotline.reply, /1900 9999/);
  assert.ok(withHotline.suggestedActions.some((action) => action.payload.phone === "115"));
  assert.match(emergencyOutput({}).reply, /115/);
  // Trước đây chuỗi ranh giới mất dấu gạch chéo nên "ngấtngây" bị coi là cấp cứu.
  assert.equal(hasEmergencySignal("ngấtngây"), false);
  assert.equal(hasEmergencySignal("mẹ tôi bị ngất"), true);
});

test("lọc buổi ở truy vấn DB và trả lời giờ cụ thể", () => {
  assert.deepEqual(startTimeOfPeriod("MORNING"), { lt: "12:00" });
  assert.deepEqual(startTimeOfPeriod("AFTERNOON"), { gte: "12:00", lt: "18:00" });
  assert.deepEqual(startTimeOfPeriod(undefined), {});

  const context = {
    departments: [],
    packages: [],
    doctors: [],
    availableSlots: [
      { id: "s1", doctorId: "d1", date: "2026-11-26", startTime: "09:00", endTime: "09:30" },
      { id: "s2", doctorId: "d1", date: "2026-11-26", startTime: "08:30", endTime: "09:00" },
    ],
  } satisfies ChatbotContext;
  const exact = preferredTimeReply(context, { date: "2026-11-26", preferredTime: "09:00" });
  assert.match(exact || "", /Khung 09:00 ngày 26\/11\/2026 còn trống/);
  assert.match(exact || "", /chỉ được giữ sau bước đó/);
  const near = preferredTimeReply(context, { date: "2026-11-26", preferredTime: "10:00" });
  assert.match(near || "", /Không còn khung đúng 10:00/);
  assert.equal(preferredTimeReply(context, { date: "2026-11-26" }), null);
});

test("đổi chủ đề giữa lúc đặt lịch luôn có nút quay lại", () => {
  assert.deepEqual(resumeBookingAction({}), []);
  assert.equal(resumeBookingAction({ departmentId: "x" })[0].type, "RESUME_BOOKING");
});

test("tri thức lịch khám tách khỏi giờ làm việc, nói rõ ngày không nhận đặt online", () => {
  const doc = bookingScheduleDoc([
    { dayOfWeek: 1, startTime: "07:30", endTime: "11:30" },
    { dayOfWeek: 1, startTime: "13:00", endTime: "17:00" },
    { dayOfWeek: 6, startTime: "07:30", endTime: "11:30" },
  ]);
  assert.ok(doc);
  assert.match(doc!.content, /Thứ hai \(07:30–17:00\)/);
  assert.match(doc!.content, /Chủ nhật: không có lịch khám đặt online|Chủ nhật.*không có lịch khám đặt online/);
  assert.equal(bookingScheduleDoc([]), null);
});

test("kiểm khoảng ngày trong tuần: AI nói thiếu thứ Bảy thì bị bỏ", () => {
  const site = ["Giờ làm việc: Thứ 2 - Thứ 7: 7h - 17h\nChủ nhật: 7h - 12h"];
  assert.equal(numbersAreGrounded("Mở cửa từ Thứ Hai đến Thứ Sáu từ 7h đến 17h.", site), false);
  assert.equal(numbersAreGrounded("Mở cửa từ thứ hai đến thứ bảy từ 7h đến 17h.", site), true);
  assert.equal(numbersAreGrounded("Chủ nhật từ 7h đến 12h.", site), true);
  // Nguồn kể từng ngày thì gộp thành khoảng vẫn đúng, miễn đủ ngày.
  const days = ["Thứ hai (07:30), Thứ ba (07:30), Thứ tư (07:30)."];
  assert.equal(numbersAreGrounded("Từ thứ hai đến thứ tư.", days), true);
  assert.equal(numbersAreGrounded("Từ thứ hai đến thứ năm.", days), false);
});

test("phân biệt hỏi bác sĩ với hỏi giờ trống bằng một quy tắc chung", () => {
  const settle = (operation: "SEARCH_DOCTOR" | "SEARCH_SLOT", message: string, time = false, doctorName = false) =>
    settleDoctorOrSlot(operation, understand(message), { time, doctorName });
  assert.equal(settle("SEARCH_SLOT", "bác sĩ nào khám tim giỏi"), "SEARCH_DOCTOR");
  assert.equal(settle("SEARCH_DOCTOR", "tối nay còn ai khám không", true), "SEARCH_SLOT");
  // Có hỏi còn chỗ, có tên bác sĩ hoặc có việc đặt lịch thì giữ ý AI đọc được.
  assert.equal(settle("SEARCH_SLOT", "bác sĩ nào còn lịch"), "SEARCH_SLOT");
  assert.equal(settle("SEARCH_SLOT", "bác sĩ An thì sao", false, true), "SEARCH_SLOT");
  assert.equal(settle("SEARCH_DOCTOR", "kiếm bác sĩ da liễu nữ"), "SEARCH_DOCTOR");
});

test("nhận ra câu tìm bác sĩ theo giới tính, không lẫn tên người, số năm, chuyên ngành hay người khám", () => {
  for (const message of ["kiếm bác sĩ da liễu nữ", "có bác sĩ nữ khoa sản không", "nữ bác sĩ khoa mắt", "bac si nu kham da lieu", "tôi muốn gặp bác sĩ nam", "bác sĩ Vy là nam hay nữ"]) {
    assert.equal(understand(message).doctorGender, true, message);
  }
  for (const message of ["bác sĩ Nguyễn Hoài Nam còn lịch không", "bác sĩ nào trên 5 năm kinh nghiệm", "bac si may nam kinh nghiem", "bác sĩ nam khoa", "bác sĩ khám cho phụ nữ mang thai", "tôi là nữ muốn gặp bác sĩ da liễu", "bác sĩ khám cho nam giới"]) {
    assert.equal(understand(message).doctorGender, false, message);
  }
  assert.equal(settleDoctorOrSlot("ASK_INFORMATION", understand("khoa mắt có bác sĩ nữ không"), { time: false, doctorName: false }), "SEARCH_DOCTOR");
});

test("đọc điều kiện lọc bác sĩ: kinh nghiệm, giá khám, số sao và thứ tự", () => {
  const read = (message: string) => {
    const found = readDoctorCriteria(message);
    return found && [...found.conditions.map((item) => `${item.field} ${item.op} ${item.value}`), ...(found.sort ? [`${found.sort.field} ${found.sort.direction}`] : [])];
  };
  const cases: [string, string[] | null][] = [
    ["bác sĩ nào trên 5 năm kinh nghiệm", ["experience gt 5"]],
    ["bac si it nhat 15 nam kinh nghiem", ["experience gte 15"]],
    ["bác sĩ có kinh nghiệm từ 5 đến 10 năm", ["experience gte 5", "experience lte 10"]],
    ["bác sĩ mắt giá dưới 300k", ["fee lt 300000"]],
    ["bác sĩ giá khám từ 200 đến 300 nghìn", ["fee gte 200000", "fee lte 300000"]],
    ["bác sĩ không quá 1,5 triệu", ["fee lte 1500000"]],
    ["bác sĩ da liễu từ 4,5 sao trở lên", ["rating gte 4.5"]],
    ["bác sĩ trên 10 năm kinh nghiệm giá dưới 300.000", ["experience gt 10", "fee lt 300000"]],
    ["bác sĩ được đánh giá cao nhất", ["rating desc"]],
    ["bác sĩ nào khám rẻ nhất", ["fee asc"]],
    ["bác sĩ tim mạch nhiều kinh nghiệm nhất", ["experience desc"]],
    // Không phải điều kiện lọc.
    ["bác sĩ An bao nhiêu năm kinh nghiệm", null],
    ["tôi đau lưng 5 năm nên gặp bác sĩ nào", null],
    ["bác sĩ nào giỏi", null],
    ["bác sĩ nào trẻ nhất", null],
  ];
  for (const [message, expected] of cases) assert.deepEqual(read(message), expected, message);
});

test("thẻ giờ khám: mỗi bác sĩ một thẻ, giờ gần yêu cầu đứng trước, không ghi phí khám khi đang chọn gói", () => {
  const slot = (doctorId: string, date: string, startTime: string, endTime = `${startTime.slice(0, 2)}:30`) => ({ id: `${doctorId}-${date}-${startTime}`, doctorId, date, startTime, endTime });
  const day = "2030-01-10";
  const hours = ["08:00", "09:00", "10:00", "13:00", "14:00"];
  const slots = [
    ...hours.map((time) => slot("d1", day, time)),
    slot("d2", day, "08:00"), slot("d3", day, "08:00"), slot("d4", day, "08:00"), slot("d1", "2030-01-11", "08:00"), slot("d1", "2030-01-12", "08:00"),
  ];
  // Tối đa ba bác sĩ, mỗi người chỉ ngày sớm nhất; một khung lặp lại không bị đếm hai lần.
  assert.deepEqual(slotCardsOf([...slots, slots[0]], {}).map((card) => [card[0].doctorId, card[0].date, card.length]), [["d1", day, 5], ["d2", day, 1], ["d3", day, 1]]);
  // Đã chọn bác sĩ thì xem được hai ngày.
  assert.deepEqual(slotCardsOf(slots.filter((item) => item.doctorId === "d1"), { doctorId: "d1" }).map((card) => card[0].date), [day, "2030-01-11"]);
  assert.deepEqual(slotCardsOf(slots, { preferredTime: "13:00" })[0].map((item) => item.startTime), ["10:00", "13:00", "14:00", "08:00", "09:00"]);

  const doctor = { id: "d1", fullName: "An", title: "BS", specialization: null, departmentId: "k1", departmentName: "Khoa Nhi", experience: 10, consultationFee: 220000 };
  const context: ChatbotContext = { departments: [], packages: [], doctors: [doctor], availableSlots: slots };
  const [group] = buildSlotResults(context, {});
  assert.equal(group.slotMinutes, 30);
  assert.equal(group.total, 7);
  assert.deepEqual(group.items[0].type === "slot" && [group.items[0].experience, group.items[0].consultationFee], [10, 220000]);
  const [withPackage] = buildSlotResults(context, { packageId: "g1" });
  assert.ok(withPackage.items.every((item) => item.type === "slot" && item.consultationFee === undefined));
  // Khung dài ngắn khác nhau thì không được ghi một độ dài chung.
  assert.equal(buildSlotResults({ ...context, availableSlots: [slot("d1", day, "08:00"), slot("d1", day, "09:00", "09:20")] }, {})[0].slotMinutes, undefined);
});

test("nút xem tất cả ghi tên khoa và mở đúng khoa khi cả danh sách cùng một khoa", () => {
  const doctor = (id: string, departmentId: string) => ({ id, fullName: id, title: null, specialization: null, departmentId, departmentName: `Khoa ${departmentId}`, consultationFee: 1 });
  const context: ChatbotContext = { departments: [], doctors: [doctor("a", "k1"), doctor("b", "k1"), doctor("c", "k2")], packages: [], availableSlots: [] };
  // Phần đang hiện cùng một khoa nhưng cả danh sách nhiều khoa: không được dẫn vào riêng khoa đó.
  assert.deepEqual(buildDoctorResults(context, undefined, 2)[0].viewAll, { label: "Xem tất cả 3 bác sĩ" });
  assert.deepEqual(buildDoctorResults(context, "k1", 1)[0].viewAll, { label: "Xem tất cả 2 bác sĩ Khoa k1", departmentId: "k1" });
  assert.deepEqual(buildPackageResults(context), []);
});
