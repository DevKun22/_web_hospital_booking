import { Resend } from "resend";
import { AppError } from "../utils/appError.js";
import { getRuntimeConfig } from "../config/runtimeConfig.js";

type SendMailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
};

class EmailService {
  private getResendClient() {
    const apiKey = getRuntimeConfig().email.resendApiKey;

    if (!apiKey) {
      throw new AppError(
        "RESEND_API_KEY chưa được cấu hình",
        500,
      );
    }

    return new Resend(apiKey);
  }

  async sendMail(input: SendMailInput) {
    const resend = this.getResendClient();

    const from = getRuntimeConfig().email.from;

    const { error } = await resend.emails.send({
      from,
      to: [input.to],
      subject: input.subject,
      text: input.text,
      html: input.html,
      attachments: input.attachments,
    });

    if (error) {
      throw new AppError(
        error.message || "Resend gửi email không thành công",
        502,
      );
    }
  }
}

export default new EmailService();
