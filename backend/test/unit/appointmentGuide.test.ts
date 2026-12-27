import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppointmentStatus } from "../../generated/prisma/enums.js";
import { appointmentGuideOf } from "../../src/utils/appointmentGuide.js";

const visit = (status: AppointmentStatus, more = {}) => ({
  status, appointmentDate: new Date("2026-12-29T00:00:00Z"), startTime: "08:00", endTime: "08:30", cancelledReason: null, hasBHYT: false, ...more,
});
const none = { checkedInAt: null, movedTo: null, recordId: null, todos: [] };
const at = (time: string) => new Date(`2026-12-${time}:00+07:00`);
const pay = { title: "Thanh toán 450.000 đ", hint: "Mở hóa đơn để thanh toán", target: { kind: "invoice" as const, id: "i1" } };
const pickup = { title: "Nhận thuốc", hint: "Đến quầy thuốc", target: { kind: "prescription" as const, id: "p1" } };

test("đã xác nhận: nhắc còn mấy ngày theo giờ Việt Nam và mời mở mã khám", () => {
  const says = (time: string) => appointmentGuideOf(visit("CONFIRMED"), none, at(time)).message;
  assert.match(says("27T23:59"), /^Còn 2 ngày\. /);
  assert.match(says("28T00:01"), /^Ngày mai, 08:00\. /);
  assert.match(says("29T06:30"), /^Hôm nay, 08:00\. /);
  const guide = appointmentGuideOf(visit("CONFIRMED"), none, at("27T09:00"));
  assert.equal(guide.action?.kind, "VISIT_CODE");
  assert.deepEqual([guide.phase, guide.progress?.current], ["WAITING", 1]);
});

test("cần mang theo: chỉ khi còn chờ khám, có thẻ BHYT thì thêm mục thẻ", () => {
  const ids = (hasBHYT: boolean, status: AppointmentStatus = "CONFIRMED") => appointmentGuideOf(visit(status, { hasBHYT }), none, at("27T09:00")).preparation.map((item) => item.id);
  assert.equal(ids(false).includes("health_insurance"), false);
  assert.equal(ids(true).includes("health_insurance"), true);
  assert.deepEqual(ids(true, "CHECKED_IN"), []);
});

test("chưa xác thực OTP thì chưa có mã khám; đã tiếp nhận thì nói giờ và không mời làm gì", () => {
  assert.equal(appointmentGuideOf(visit("PENDING_OTP"), none, at("27T09:00")).action, null);
  const arrived = appointmentGuideOf(visit("CHECKED_IN"), { ...none, checkedInAt: at("29T08:05") }, at("29T08:10"));
  assert.deepEqual([arrived.phase, arrived.message, arrived.action], ["AT_CLINIC", "Đã tiếp nhận lúc 08:05. Chờ bác sĩ gọi vào khám.", null]);
});

test("khám xong: việc còn lại đứng trước kết quả", () => {
  const one = appointmentGuideOf(visit("COMPLETED"), { ...none, recordId: "r1", todos: [pay] });
  assert.equal(one.message, "Đã có kết quả khám. Còn 1 việc: Thanh toán 450.000 đ. Mở hóa đơn để thanh toán.");
  assert.deepEqual(one.action, { kind: "INVOICE", label: "Mở hóa đơn", targetId: "i1" });
  const two = appointmentGuideOf(visit("COMPLETED"), { ...none, todos: [pickup, pay] });
  assert.equal(two.message, "Còn 2 việc.");
  assert.equal(two.action?.targetId, "p1");
  assert.equal(appointmentGuideOf(visit("COMPLETED"), { ...none, recordId: "r1" }).action?.kind, "RECORD");
  assert.equal(appointmentGuideOf(visit("COMPLETED"), none).action, null);
});

test("lịch không còn hiệu lực: nói lý do và lối đi tiếp", () => {
  for (const status of ["CANCELLED_BY_PATIENT", "CANCELLED_BY_DOCTOR", "CANCELLED_BY_ADMIN"] as const) {
    const guide = appointmentGuideOf(visit(status, { cancelledReason: " Bác sĩ bận " }), none);
    assert.deepEqual([guide.phase, guide.message, guide.action?.kind, guide.progress], ["CLOSED", "Lý do: Bác sĩ bận", "REBOOK", null]);
  }
  assert.equal(appointmentGuideOf(visit("NO_SHOW"), none).action?.kind, "REBOOK");
  const moved = appointmentGuideOf(visit("RESCHEDULED"), { ...none, movedTo: { id: "n1", appointmentDate: new Date("2027-01-02T00:00:00Z"), startTime: "14:00" } });
  assert.equal(moved.message, "Đã chuyển sang 14:00 ngày 02/01/2027.");
  assert.deepEqual(moved.action, { kind: "APPOINTMENT", label: "Xem lịch mới", targetId: "n1" });
});

test("quá giờ chưa ghi nhận: mời liên hệ; đã đến khám rồi thì không mời đặt lại", () => {
  const missed = appointmentGuideOf(visit("CONFIRMED"), none, at("29T09:00"));
  assert.deepEqual([missed.phase, missed.action?.kind, missed.preparation.length], ["OVERDUE", "REBOOK", 0]);
  const unclosed = appointmentGuideOf(visit("IN_PROGRESS"), none, at("30T09:00"));
  assert.deepEqual([unclosed.phase, unclosed.action], ["OVERDUE", null]);
});
