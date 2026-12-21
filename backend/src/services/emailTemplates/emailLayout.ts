export const escapeEmailHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

type EmailTone = "otp" | "appointment" | "security";

const colors: Record<EmailTone, string> = {
  otp: "#0369a1",
  appointment: "#087f8c",
  security: "#b42318",
};

export const renderEmailLayout = (input: {
  title: string;
  lead: string;
  body: string;
  tone: EmailTone;
  action?: { label: string; url: string };
}) => {
  const accent = colors[input.tone];
  return `<!doctype html>
<html lang="vi">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body style="margin:0;padding:0;background:#f3f7fa;color:#102a43;font-family:Arial,Helvetica,sans-serif">
    <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;background:#f3f7fa">
      <tr><td align="center" style="padding:24px 12px">
        <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;max-width:560px;border-collapse:collapse">
          <tr><td style="padding:0 4px 16px;color:#086a9f;font-size:22px;font-weight:700">DevKunCare</td></tr>
          <tr><td style="padding:24px;border:1px solid #dce6ed;border-top:4px solid ${accent};border-radius:10px;background:#fff">
            <h1 style="margin:0 0 12px;font-size:22px;line-height:1.35">${escapeEmailHtml(input.title)}</h1>
            <p style="margin:0 0 20px;font-size:15px;line-height:1.6">${escapeEmailHtml(input.lead)}</p>
            ${input.body}
            ${input.action ? `<p style="margin:24px 0 0"><a href="${escapeEmailHtml(input.action.url)}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:${accent};color:#fff;text-decoration:none;font-size:15px;font-weight:700">${escapeEmailHtml(input.action.label)}</a></p>` : ""}
          </td></tr>
          <tr><td style="padding:16px 4px 0;color:#5b7083;font-size:12px;line-height:1.5">Email tự động từ DevKunCare. Vui lòng không trả lời email này.</td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
};
