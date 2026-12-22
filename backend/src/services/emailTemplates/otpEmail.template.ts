import type { OtpPurpose } from "../../../generated/prisma/enums.js";
import { getRuntimeConfig } from "../../config/runtimeConfig.js";
import { escapeEmailHtml, renderEmailLayout } from "./emailLayout.js";

type OtpEmailTemplateInput = {
  otp: string;
  purpose: OtpPurpose;
  expiresInSeconds: number;
};

const purposes: Record<OtpPurpose, { subject: string; description: string }> = {
  BOOK_APPOINTMENT: { subject: "Mã xác thực đặt lịch khám", description: "xác nhận đặt lịch khám" },
  PATIENT_PORTAL_LOGIN: { subject: "Mã đăng nhập cổng người khám", description: "đăng nhập cổng người khám" },
  ADMIN_LOGIN: { subject: "Mã đăng nhập dashboard quản trị viên", description: "đăng nhập dashboard quản trị viên" },
  DOCTOR_LOGIN: { subject: "Mã đăng nhập dashboard bác sĩ", description: "đăng nhập dashboard bác sĩ" },
  STAFF_LOGIN: { subject: "Mã đăng nhập dashboard nhân viên", description: "đăng nhập dashboard nhân viên" },
  PHARMACIST_LOGIN: { subject: "Mã đăng nhập dashboard dược sĩ", description: "đăng nhập dashboard dược sĩ" },
  ACCOUNT_DELETION: { subject: "Mã xác nhận xóa tài khoản", description: "xác nhận xóa tài khoản người khám" },
};

export const buildOtpEmailTemplate = (input: OtpEmailTemplateInput) => {
  const brandName = getRuntimeConfig().email.brandName;
  const expiry = input.expiresInSeconds % 60 === 0
    ? `${input.expiresInSeconds / 60} phút`
    : `${input.expiresInSeconds} giây`;
  const purpose = purposes[input.purpose];

  return {
    subject: purpose.subject,
    text: [
      brandName,
      "",
      `Mã xác thực của bạn: ${input.otp}`,
      "",
      `Nhập mã để ${purpose.description}. Mã có hiệu lực trong ${expiry}.`,
      "Không chia sẻ mã này cho bất kỳ ai.",
      "",
      "Nếu bạn không yêu cầu mã này, vui lòng bỏ qua email.",
    ].join("\n"),
    html: renderEmailLayout({
      preheader: `${input.otp} là mã của bạn, hiệu lực ${expiry}.`,
      title: purpose.subject,
      lead: `Nhập mã này để ${purpose.description}.`,
      tone: "otp",
      body: `<div style="margin:0 0 16px;padding:16px;border-radius:8px;background:#eff7fb;text-align:center;font-size:34px;font-weight:700;letter-spacing:8px;word-break:break-all">${escapeEmailHtml(input.otp)}<br></div>
        <p style="margin:0 0 12px;font-size:14px;line-height:1.6">Mã có hiệu lực trong <strong>${escapeEmailHtml(expiry)}</strong>. Không chia sẻ mã cho bất kỳ ai.</p>
        <p style="margin:0;color:#5b7083;font-size:14px;line-height:1.6">Nếu bạn không yêu cầu mã này, vui lòng bỏ qua email.</p>`,
    }),
  };
};
