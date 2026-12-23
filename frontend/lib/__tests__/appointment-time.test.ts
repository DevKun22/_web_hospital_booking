import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appointmentStatusDisplay } from "@/lib/patient-status";
import { appointmentStart, cancelState, isOverdueAppointment, isUpcomingAppointment, rescheduleState } from "@/lib/appointment-time";

const item = { appointmentDate: "2026-12-10T00:00:00.000Z", startTime: "08:00", endTime: "08:30", status: "CONFIRMED" };

describe("giờ khám theo múi giờ Việt Nam", () => {
  it("giờ bắt đầu không phụ thuộc múi giờ máy", () => {
    assert.equal(appointmentStart(item).toISOString(), "2026-12-10T01:00:00.000Z");
  });

  it("sắp tới đến đúng mốc máy chủ gửi, sau đó là quá giờ chưa ghi nhận", () => {
    const lasting = { ...item, activeUntil: "2026-12-10T01:30:00.000Z" };
    assert.equal(isUpcomingAppointment(lasting, new Date("2026-12-10T01:29:00Z")), true);
    assert.equal(isUpcomingAppointment(lasting, new Date("2026-12-10T01:30:00Z")), false);
    assert.equal(isOverdueAppointment(lasting, new Date("2026-12-10T01:30:00Z")), true);
    assert.equal(isOverdueAppointment({ ...lasting, status: "COMPLETED", activeUntil: null }, new Date("2027-01-01T00:00:00Z")), false);
    assert.equal(appointmentStatusDisplay("CONFIRMED", true).label, "Chưa ghi nhận đến khám");
    assert.equal(appointmentStatusDisplay("CHECKED_IN", true).label, "Đã đến, chưa ghi nhận khám xong");
    assert.equal(isUpcomingAppointment({ ...item, status: "COMPLETED" }, new Date("2026-12-01T00:00:00Z")), false);
    // Bản ghi cũ của lịch đã đổi không còn hiệu lực dù ngày cũ chưa tới.
    assert.equal(isUpcomingAppointment({ ...item, status: "RESCHEDULED" }, new Date("2026-12-01T00:00:00Z")), false);
    assert.equal(cancelState({ ...item, status: "RESCHEDULED" }, new Date("2026-12-01T00:00:00Z")), "none");
  });

  it("trạng thái tự đổi giờ theo hạn và số lượt", () => {
    const reschedule = { remaining: 1, deadline: "2026-12-09T01:00:00.000Z" };
    assert.equal(rescheduleState({ reschedule }, new Date("2026-12-09T00:00:00Z")), "open");
    assert.equal(rescheduleState({ reschedule }, new Date("2026-12-09T01:00:00Z")), "expired");
    assert.equal(rescheduleState({ reschedule: { ...reschedule, remaining: 0 } }, new Date("2026-12-01T00:00:00Z")), "used");
    assert.equal(rescheduleState({ reschedule: null }), "none");
  });

  it("chỉ cho tự hủy trước mốc của máy chủ", () => {
    const withDeadline = { ...item, cancelDeadline: "2026-12-09T01:00:00.000Z" };
    assert.equal(cancelState(withDeadline, new Date("2026-12-09T00:59:00Z")), "open");
    assert.equal(cancelState(withDeadline, new Date("2026-12-09T01:00:00Z")), "expired");
    assert.equal(cancelState(item, new Date("2026-12-10T00:00:00Z")), "open");
    assert.equal(cancelState({ ...item, status: "COMPLETED" }), "none");
  });
});
