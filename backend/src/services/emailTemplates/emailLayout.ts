export const escapeEmailHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

type EmailTone = "otp" | "appointment" | "security";

// Hộp thư ghép chữ các khối liền nhau khi làm dòng xem trước, nên mỗi khối kết thúc bằng <br> (không thêm dòng khi hiển thị).
const colors: Record<EmailTone, string> = {
  otp: "#0369a1",
  appointment: "#087f8c",
  security: "#b42318",
};

// Đoạn ẩn đầu thư: hộp thư lấy làm dòng xem trước. Phần đệm phía sau giữ cho chữ trong thân thư không bị nối vào dòng đó.
const preheaderBlock = (text: string) =>
  `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeEmailHtml(text)}${"&#847;&zwnj;&nbsp;".repeat(80)}</div>`;

export const renderEmailLayout = (input: {
  preheader: string;
  title: string;
  lead?: string;
  body: string;
  tone: EmailTone;
  action?: { label: string; url: string };
  links?: { label: string; url: string }[];
}) => {
  const accent = colors[input.tone];
  return `<!doctype html>
<html lang="vi">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body style="margin:0;padding:0;background:#f3f7fa;color:#102a43;font-family:Arial,Helvetica,sans-serif">
    ${preheaderBlock(input.preheader)}
    <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;background:#f3f7fa">
      <tr><td align="center" style="padding:24px 12px">
        <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;max-width:480px;border-collapse:collapse">
          <tr><td style="padding:0 4px 12px;color:#086a9f;font-size:20px;font-weight:700">DevKunCare<br></td></tr>
          <tr><td style="padding:24px 20px;border:1px solid #dce6ed;border-radius:12px;background:#fff">
            <h1 style="margin:0 0 12px;font-size:20px;line-height:1.35">${escapeEmailHtml(input.title)}</h1>
            ${input.lead ? `<p style="margin:0 0 16px;font-size:15px;line-height:1.6">${escapeEmailHtml(input.lead)}</p>` : ""}
            ${input.body}
            ${input.action ? `<p style="margin:20px 0 0"><a href="${escapeEmailHtml(input.action.url)}" style="display:block;padding:14px 18px;border-radius:8px;background:${accent};color:#fff;text-align:center;text-decoration:none;font-size:16px;font-weight:700">${escapeEmailHtml(input.action.label)}</a></p>` : ""}
            ${input.links?.length ? `<p style="margin:14px 0 0;text-align:center;font-size:14px">${input.links.map((link) => `<a href="${escapeEmailHtml(link.url)}" style="color:#086a9f;font-weight:700">${escapeEmailHtml(link.label)}</a>`).join(" &middot; ")}</p>` : ""}
          </td></tr>
          <tr><td style="padding:14px 4px 0;color:#5b7083;font-size:12px;line-height:1.5">Email tự động từ DevKunCare. Vui lòng không trả lời email này.<br></td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
};
