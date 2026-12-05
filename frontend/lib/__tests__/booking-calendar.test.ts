import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCalendarFile } from "@/features/booking/calendar";

describe("tệp thêm vào lịch", () => {
  it("giờ Việt Nam ghi theo UTC, ký tự đặc biệt được thoát", () => {
    const file = buildCalendarFile(
      { code: "BK1", date: "2026-12-10T00:00:00.000Z", startTime: "08:00", endTime: "08:30", title: "Lịch khám", location: "Cơ sở A, 1 Đường B; tầng 2" },
      new Date("2026-12-01T00:00:00Z"),
    );
    assert.ok(file.includes("DTSTART:20261210T010000Z"));
    assert.ok(file.includes("DTEND:20261210T013000Z"));
    assert.ok(file.includes("LOCATION:Cơ sở A\\, 1 Đường B\\; tầng 2"));
  });
});
