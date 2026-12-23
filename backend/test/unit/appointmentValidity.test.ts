import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppointmentStatus } from "../../generated/prisma/enums.js";
import { activeUntilOf, appointmentGroupOf } from "../../src/utils/appointmentValidity.js";

const visit = (status: AppointmentStatus) => ({ status, appointmentDate: new Date("2026-12-21T00:00:00Z"), endTime: "10:30" });
const at = (time: string) => new Date(`2026-12-${time}:00+07:00`);

test("chưa đến khám: còn hiệu lực đến hết khung giờ, theo giờ Việt Nam", () => {
  assert.equal(activeUntilOf(visit("CONFIRMED")), "2026-12-21T03:30:00.000Z");
  for (const status of ["PENDING_OTP", "PENDING_CONFIRM", "CONFIRMED"] as const) {
    assert.equal(appointmentGroupOf(visit(status), at("21T10:29")), "UPCOMING");
    assert.equal(appointmentGroupOf(visit(status), at("21T10:30")), "OVERDUE");
  }
});

test("đã tiếp nhận hoặc đang khám: còn hiệu lực đến hết ngày khám", () => {
  for (const status of ["CHECKED_IN", "IN_PROGRESS"] as const) {
    assert.equal(appointmentGroupOf(visit(status), at("21T23:59")), "UPCOMING");
    assert.equal(appointmentGroupOf(visit(status), at("22T00:00")), "UNCLOSED");
  }
});

test("lịch đã đóng không phụ thuộc giờ", () => {
  const closed = { COMPLETED: "DONE", RESCHEDULED: "MOVED", NO_SHOW: "NO_SHOW", CANCELLED_BY_PATIENT: "CANCELLED", CANCELLED_BY_DOCTOR: "CANCELLED", CANCELLED_BY_ADMIN: "CANCELLED" } as const;
  for (const [status, group] of Object.entries(closed)) {
    assert.equal(activeUntilOf(visit(status as AppointmentStatus)), null);
    assert.equal(appointmentGroupOf(visit(status as AppointmentStatus), at("01T08:00")), group);
  }
});
