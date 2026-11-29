import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bookingNeedsOtp, classifyCreateResult, type PendingAppointment } from "@/features/booking/model";
import type { Appointment } from "@/lib/types";

describe("đặt lịch có bước OTP không", () => {
  it("chỉ người đã đăng nhập đặt cho chính mình mới bỏ qua OTP và điều khoản", () => {
    assert.equal(bookingNeedsOtp(false, ""), true, "khách");
    assert.equal(bookingNeedsOtp(false, "dep-1"), true, "khách chọn người thân (không xảy ra nhưng vẫn cần OTP)");
    assert.equal(bookingNeedsOtp(true, "dep-1"), true, "đã đăng nhập, đặt cho người thân");
    assert.equal(bookingNeedsOtp(true, ""), false, "đã đăng nhập, đặt cho chính mình");
  });
});

describe("phản hồi tạo lịch", () => {
  const pending = { appointmentId: "a1", bookingCode: "BK1", patientPhone: "0900000000", expiresIn: 300, holdReleaseToken: "tok" };

  it("phiếu chờ OTP", () => {
    const result = classifyCreateResult(pending);
    assert.equal(result.kind, "pending");
    assert.equal((result as { pending: PendingAppointment }).pending.bookingCode, "BK1");
    assert.equal(classifyCreateResult({ ...pending, otpRequired: true }).kind, "pending");
  });

  it("otpRequired=false kèm lịch là đã xác nhận ngay", () => {
    const appointment = { id: "a2", bookingCode: "BK2", status: "CONFIRMED" } as unknown as Appointment;
    const result = classifyCreateResult({ otpRequired: false, appointment });
    assert.deepEqual(result, { kind: "confirmed", appointment });
  });

  it("phản hồi thiếu dữ liệu thì báo lỗi, không coi là thành công", () => {
    assert.throws(() => classifyCreateResult(null));
    assert.throws(() => classifyCreateResult({}));
    assert.throws(() => classifyCreateResult({ otpRequired: false }));
    assert.throws(() => classifyCreateResult({ otpRequired: false, appointment: {} }));
    assert.throws(() => classifyCreateResult({ appointmentId: "a1" }));
  });
});
