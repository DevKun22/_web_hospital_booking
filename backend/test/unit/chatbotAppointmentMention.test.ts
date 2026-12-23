import assert from "node:assert/strict";
import test from "node:test";
import { appointmentGroupOf, mentionedAppointments } from "../../src/services/chatbot/language/appointment.mention.js";

const TODAY = "2026-12-24";
const visit = (id: string, day: string, startTime: string, doctor: string, department: string) => ({
  id,
  bookingCode: `BK2026122300000${id}`,
  appointmentDate: new Date(`${day}T00:00:00.000Z`),
  startTime,
  doctor: { user: { fullName: doctor } },
  department: { name: department },
});
const VISITS = [
  visit("1", "2026-12-31", "08:30", "Bùi Thu Lan", "Khoa tim mạch"),
  visit("2", "2026-12-22", "11:00", "Bùi Thu Lan", "Khoa tim mạch"),
  visit("3", "2026-12-21", "10:00", "Đỗ Quang Huy", "Da liễu"),
  visit("4", "2026-12-25", "14:00", "Nguyễn Văn Mai", "Khoa mắt"),
];

test("nhắc lịch nào thì ra đúng lịch đó, theo ngày, giờ, bác sĩ, khoa hay mã", () => {
  const cases: [string, string][] = [
    ["Hủy lịch 21 đi", "3"],
    ["huy lich 21 di", "3"],
    ["hủy lịch ngày 21", "3"],
    ["hủy hôm 21 giúp tôi", "3"],
    ["hủy lịch 21/12", "3"],
    ["hủy ngày 31 tháng 12", "1"],
    ["hủy lịch ngày mai", "4"],
    ["hủy lịch thứ sáu", "4"],
    ["hủy lịch 10 giờ", "3"],
    ["hủy lịch 2 giờ chiều", "4"],
    ["hủy lịch bác sĩ Huy", "3"],
    ["hủy lịch với Quang Huy", "3"],
    ["hủy lịch da liễu", "3"],
    ["hủy lịch bác sĩ Lan ngày 22", "2"],
    ["hủy lịch BK20261223000001", "1"],
  ];
  for (const [message, id] of cases) {
    const found = mentionedAppointments(VISITS, message, TODAY);
    assert.deepEqual(found.matches.map((item) => item.id), [id], message);
    assert.equal(found.said, true, message);
  }
});

test("nhắc lịch không có thì không khớp lịch nào, không lấy đại lịch khác", () => {
  for (const message of ["hủy lịch 20", "hủy lịch 21/11", "hủy lịch bác sĩ Tuấn", "hủy lịch ngày kia", "hủy lịch BK20261223999999"]) {
    const found = mentionedAppointments(VISITS, message, TODAY);
    assert.deepEqual([found.said, found.matches.length], [true, 0], message);
  }
});

test("câu trống thì không nhắc gì; phần lạ thì báo chưa rõ để hỏi lại", () => {
  for (const message of ["hủy lịch hẹn giúp tôi", "Hủy lịch đi", "tôi muốn hủy lịch khám"]) {
    const found = mentionedAppointments(VISITS, message, TODAY);
    assert.deepEqual([found.said, found.unclear], [false, false], message);
  }
  for (const message of ["hủy lịch của mẹ", "hủy 2 lịch", "hủy lịch răng hàm mặt", "hủy tất cả lịch"]) {
    const found = mentionedAppointments(VISITS, message, TODAY);
    assert.deepEqual([found.said, found.unclear], [false, true], message);
  }
});

test("lịch đã qua ngày không phải sắp tới; lịch chờ xác nhận không phải đã hủy", () => {
  assert.equal(appointmentGroupOf("CONFIRMED", "2026-12-21", TODAY), "MISSED");
  assert.equal(appointmentGroupOf("CONFIRMED", TODAY, TODAY), "UPCOMING");
  assert.equal(appointmentGroupOf("PENDING_CONFIRM", "2026-12-31", TODAY), "UPCOMING");
  assert.equal(appointmentGroupOf("COMPLETED", "2026-12-21", TODAY), "DONE");
  assert.equal(appointmentGroupOf("RESCHEDULED", "2026-12-31", TODAY), "MOVED");
  assert.equal(appointmentGroupOf("CANCELLED_BY_PATIENT", "2026-12-31", TODAY), "CANCELLED");
});
