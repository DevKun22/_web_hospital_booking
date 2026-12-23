export const escapeEmailHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

// Hộp thư ghép chữ các khối liền nhau khi làm dòng xem trước, nên mỗi khối kết thúc bằng <br> (không thêm dòng khi hiển thị).

// Đoạn ẩn đầu thư: hộp thư lấy làm dòng xem trước. Phần đệm phía sau giữ cho chữ trong thân thư không bị nối vào dòng đó.
const preheaderBlock = (text: string) =>
  `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeEmailHtml(text)}${"&#847;&zwnj;&nbsp;".repeat(80)}</div>`;

// Thư chữ đen trên nền trắng, căn giữa: không khung màu, không nhãn màu, đọc được ngay trên điện thoại.
export const renderEmailLayout = (input: {
  preheader: string;
  title: string;
  lead?: string;
  body: string;
  action?: { label: string; url: string };
  links?: { label: string; url: string }[];
  /** Thư mã xác thực bỏ dòng cuối để phần xem trước ngắn nhất. */
  footer?: boolean;
}) => `<!doctype html>
<html lang="vi">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body style="margin:0;padding:0;background:#fff;color:#111;font-family:Arial,Helvetica,sans-serif">
    ${preheaderBlock(input.preheader)}
    <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse">
      <tr><td align="center" style="padding:24px 16px">
        <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;max-width:440px;border-collapse:collapse;text-align:center">
          <tr><td style="padding:0 0 20px;font-size:16px;font-weight:700">DevKunCare<br></td></tr>
          <tr><td>
            <h1 style="margin:0 0 12px;font-size:19px;line-height:1.4">${escapeEmailHtml(input.title)}</h1>
            ${input.lead ? `<p style="margin:0 0 16px;font-size:15px;line-height:1.6">${escapeEmailHtml(input.lead)}</p>` : ""}
            ${input.body}
            ${input.action ? `<p style="margin:24px 0 0"><a href="${escapeEmailHtml(input.action.url)}" style="display:block;padding:14px 18px;border-radius:8px;background:#111;color:#fff;text-decoration:none;font-size:16px;font-weight:700">${escapeEmailHtml(input.action.label)}</a></p>` : ""}
            ${input.links?.length ? `<p style="margin:14px 0 0;font-size:14px">${input.links.map((link) => `<a href="${escapeEmailHtml(link.url)}" style="color:#111;font-weight:700">${escapeEmailHtml(link.label)}</a>`).join(" &middot; ")}</p>` : ""}
          </td></tr>
          ${input.footer === false ? "" : `<tr><td style="padding:24px 0 0;color:#666;font-size:12px;line-height:1.5">Email tự động từ DevKunCare. Vui lòng không trả lời email này.<br></td></tr>`}
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
