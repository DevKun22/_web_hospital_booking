import assert from "node:assert/strict";
import { test } from "node:test";
import { computeBookingWindow, isNotOpenYet, isOpenForBooking, isTooSoon } from "../../src/utils/bookingWindow.js";
import { parseDateOnly } from "../../src/utils/time.js";

// 23:30 ngày 10/12 giờ Việt Nam.
const now = new Date("2026-12-10T16:30:00.000Z");
const day = (value: string) => parseDateOnly(value);

test("booking window counts today as the first open day", () => {
  const window = computeBookingWindow(14, 0, now);
  assert.equal(isNotOpenYet(window, day("2026-12-23")), false);
  assert.equal(isNotOpenYet(window, day("2026-12-24")), true);
  assert.equal(isOpenForBooking(window, day("2026-12-10"), "23:45"), true);
  assert.equal(isOpenForBooking(window, day("2026-12-10"), "23:30"), false);
});

test("minimum lead time can push the earliest bookable slot into tomorrow", () => {
  const window = computeBookingWindow(14, 120, now);
  assert.equal(isTooSoon(window, day("2026-12-10"), "23:45"), true);
  assert.equal(isTooSoon(window, day("2026-12-11"), "01:30"), true);
  assert.equal(isTooSoon(window, day("2026-12-11"), "01:45"), false);
});
