import type { OtpPurpose } from "../../../generated/prisma/enums.js";
import { escapeEmailHtml, renderEmailLayout } from "./emailLayout.js";

type OtpEmailTemplateInput = {
  otp: string;
  purpose: OtpPurpose;
  expiresInSeconds: number;
};

const purposes: Record<OtpPurpose, { subject: string }> = {
  BOOK_APPOINTMENT: { subject: "Mã xác thực đặt lịch khám" },
  PATIENT_PORTAL_LOGIN: { subject: "Mã đăng nhập cổng người khám" },
  ADMIN_LOGIN: { subject: "Mã đăng nhập dashboard quản trị viên" },
  DOCTOR_LOGIN: { subject: "Mã đăng nhập dashboard bác sĩ" },
  STAFF_LOGIN: { subject: "Mã đăng nhập dashboard nhân viên" },
  PHARMACIST_LOGIN: { subject: "Mã đăng nhập dashboard dược sĩ" },
  ACCOUNT_DELETION: { subject: "Mã xác nhận xóa tài khoản" },
  PASSWORD_RESET: { subject: "Mã đặt lại mật khẩu" },
};

export const buildOtpEmailTemplate = (input: OtpEmailTemplateInput) => {
  const expiry = input.expiresInSeconds % 60 === 0
    ? `${input.expiresInSeconds / 60} phút`
    : `${input.expiresInSeconds} giây`;
  const purpose = purposes[input.purpose];

  return {
    subject: purpose.subject,
    text: [
      `${purpose.subject}: ${input.otp}`,
      `Hết hạn sau ${expiry}. Không chia sẻ mã này.`,
      "Không phải bạn yêu cầu? Hãy bỏ qua thư này.",
    ].join("\n"),
    html: renderEmailLayout({
      preheader: `Mã: ${input.otp}. Hết hạn sau ${expiry}.`,
      title: purpose.subject,
      footer: false,
      body: `<div style="margin:8px 0 16px;font-size:36px;font-weight:700;letter-spacing:8px;word-break:break-all">${escapeEmailHtml(input.otp)}<br></div>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6">Hết hạn sau <strong>${escapeEmailHtml(expiry)}</strong>. Không chia sẻ mã này.<br></p>
        <p style="margin:0;color:#666;font-size:13px;line-height:1.6">Không phải bạn yêu cầu? Hãy bỏ qua thư này.<br></p>`,
    }),
  };
};
