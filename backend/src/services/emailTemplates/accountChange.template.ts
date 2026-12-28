import { getRuntimeConfig } from "../../config/runtimeConfig.js";
import { escapeEmailHtml, renderEmailLayout } from "./emailLayout.js";

export type AccountChangeKind =
  | "PASSWORD_RESET"
  | "PASSWORD_RESET_BY_EMAIL"
  | "EMAIL_CHANGED"
  | "PHONE_CHANGED"
  | "ROLE_CHANGED";

const changeLabel: Record<AccountChangeKind, string> = {
  PASSWORD_RESET: "Mật khẩu đã được quản trị viên đặt lại; bạn cần đổi mật khẩu khi đăng nhập lại",
  PASSWORD_RESET_BY_EMAIL: "Mật khẩu vừa được đặt lại bằng mã gửi tới email này; mọi thiết bị đã bị đăng xuất",
  EMAIL_CHANGED: "Email nhận mã đăng nhập của tài khoản đã được thay đổi",
  PHONE_CHANGED: "Số điện thoại đăng nhập của tài khoản đã được thay đổi",
  ROLE_CHANGED: "Vai trò của tài khoản đã được thay đổi",
};

// Thư cảnh báo gửi tới email CŨ của chủ tài khoản khi thông tin đăng nhập bị người khác thay đổi.
// Không bao giờ chứa mật khẩu mới hay email, số điện thoại mới ở dạng đầy đủ.
export const buildAccountChangeEmailTemplate = (input: {
  changes: AccountChangeKind[];
  at: Date;
}) => {
  const brandName = getRuntimeConfig().email.brandName;
  const time = new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(input.at);
  const lines = input.changes.map((change) => changeLabel[change]);

  return {
    subject: "Thông tin tài khoản dashboard vừa thay đổi",
    text: [
      brandName,
      "",
      `Vào ${time} (giờ Việt Nam), tài khoản dashboard của bạn có thay đổi:`,
      ...lines.map((line) => `- ${line}`),
      "",
      "Nếu bạn nhận ra thay đổi này, bạn không cần làm gì thêm.",
      "Nếu không nhận ra, hãy liên hệ quản trị viên ngay.",
      "Email này được gửi đến địa chỉ trước khi thay đổi. DevKunCare không gửi mật khẩu mới qua email.",
    ].join("\n"),
    html: renderEmailLayout({
      preheader: `Thay đổi lúc ${time}. Nếu không phải bạn, hãy liên hệ quản trị viên ngay.`,
      title: "Thông tin tài khoản dashboard vừa thay đổi",
      lead: `Vào ${time} (giờ Việt Nam), tài khoản dashboard của bạn có thay đổi:`,
      body: `${lines.map((line) => `<p style="margin:0 0 8px;font-size:15px;font-weight:700;line-height:1.5">${escapeEmailHtml(line)}<br></p>`).join("")}
        <p style="margin:16px 0 12px;font-size:14px;line-height:1.6">Nếu bạn nhận ra thay đổi này, bạn không cần làm gì thêm. Nếu không nhận ra, hãy liên hệ quản trị viên ngay.</p>
        <p style="margin:0;color:#666;font-size:13px;line-height:1.6">Email này được gửi đến địa chỉ trước khi thay đổi. DevKunCare không gửi mật khẩu mới qua email.</p>`,
    }),
  };
};
