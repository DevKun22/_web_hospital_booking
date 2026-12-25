import assert from "node:assert/strict";
import test from "node:test";
import { nextVisitOf, visitTabOf } from "../doctor-day";
import type { AppointmentStatus } from "../types";

const visit = (status: AppointmentStatus, startTime = "08:00", timeGroup: "UPCOMING" | "OVERDUE" = "UPCOMING") => ({ status, startTime, timeGroup });

test("ca tiếp theo: đang khám, rồi đã đến, rồi gần giờ nhất; bỏ lịch quá giờ", () => {
  const late = visit("CONFIRMED", "07:00", "OVERDUE");
  const later = visit("CONFIRMED", "10:00");
  const soon = visit("CONFIRMED", "09:00");
  const arrived = visit("CHECKED_IN", "11:00");
  const running = visit("IN_PROGRESS", "12:00");
  assert.equal(nextVisitOf([late, later, soon, arrived, running]), running);
  assert.equal(nextVisitOf([late, later, soon, arrived]), arrived);
  assert.equal(nextVisitOf([late, later, soon]), soon);
  assert.equal(nextVisitOf([late, visit("COMPLETED")]), null);
});

test("lịch không diễn ra có nhóm riêng nên các nhóm cộng đủ tổng", () => {
  const statuses: AppointmentStatus[] = ["PENDING_CONFIRM", "CONFIRMED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED", "NO_SHOW", "RESCHEDULED", "CANCELLED_BY_DOCTOR"];
  assert.deepEqual(statuses.map(visitTabOf), ["waiting", "waiting", "waiting", "progress", "done", "missed", "missed", "missed"]);
});
