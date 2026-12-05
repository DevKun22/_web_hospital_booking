import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appointmentStart, cancelState, isUpcomingAppointment, rescheduleState } from "@/lib/appointment-time";

const item = { appointmentDate: "2026-12-10T00:00:00.000Z", startTime: "08:00", endTime: "08:30", status: "CONFIRMED" };

describe("giờ khám theo múi giờ Việt Nam", () => {
  it("giờ bắt đầu không phụ thuộc múi giờ máy", () => {
    assert.equal(appointmentStart(item).toISOString(), "2026-12-10T01:00:00.000Z");
  });

  it("sắp tới đến hết khung giờ, lượt đã tiếp nhận đến hết ngày", () => {
    assert.equal(isUpcomingAppointment(item, new Date("2026-12-10T01:15:00Z")), true);
    assert.equal(isUpcomingAppointment(item, new Date("2026-12-10T01:31:00Z")), false);
    assert.equal(isUpcomingAppointment({ ...item, status: "IN_PROGRESS" }, new Date("2026-12-10T10:00:00Z")), true);
    assert.equal(isUpcomingAppointment({ ...item, status: "CHECKED_IN" }, new Date("2026-12-10T17:30:00Z")), false);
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
