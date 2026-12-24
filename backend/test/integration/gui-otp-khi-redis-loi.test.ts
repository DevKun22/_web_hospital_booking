import { afterEach } from "node:test";
import { assert, prisma, test } from "./support/context.js";
import { getBackgroundQueue, type BackgroundJobData } from "../../src/queues/background.queue.js";
import AuthOtpService from "../../src/services/authOtp.service.js";
import OtpDeliveryService from "../../src/services/otpDelivery.service.js";
import OtpSenderService from "../../src/services/otpSender.service.js";
import { unsealOtp } from "../../src/utils/otpJobSeal.js";

// Gửi OTP khi Redis lỗi giữa chừng: không gửi mã vô dụng, không gửi hai lần, và không để mã kẹt trong hàng đợi.

const originalSend = OtpSenderService.send;
const originalDelay = OtpDeliveryService.fallbackDelayMs;
afterEach(() => {
  OtpSenderService.send = originalSend;
  OtpDeliveryService.fallbackDelayMs = originalDelay;
});

const recordSends = (run: () => Promise<void> = async () => undefined) => {
  const sent: { otp: string; expiresInSeconds: number }[] = [];
  OtpSenderService.send = async (input) => {
    sent.push(input);
    await run();
  };
  return sent;
};

const createOtp = async (data: object = {}) => {
  const { id } = await prisma.otpCode.create({
    data: { email: "otp-redis@example.test", code: "x", purpose: "BOOK_APPOINTMENT", expiresAt: new Date(Date.now() + 120_000), ...data },
  });
  return { otpCodeId: id, email: "otp-redis@example.test", purpose: "BOOK_APPOINTMENT" as const, otp: "123456" };
};
const statusOf = async (id: string) => (await prisma.otpCode.findUniqueOrThrow({ where: { id } })).deliveryStatus;
const waitFor = async (check: () => boolean | Promise<boolean>) => {
  for (let i = 0; i < 60 && !(await check()); i += 1) await new Promise((resolve) => setTimeout(resolve, 50));
};

test("việc gửi OTP chạy muộn: bỏ qua mã hết hạn, đã dùng hoặc đã gửi thẳng", async () => {
  const sent = recordSends();
  for (const data of [
    { expiresAt: new Date(Date.now() - 1000) },
    { usedAt: new Date() },
    { deliveryStatus: "SENT", deliveredAt: new Date(Date.now() - 60_000) },
  ]) {
    assert.equal(await OtpDeliveryService.deliver(await createOtp(data)), "SKIPPED");
  }
  assert.equal(sent.length, 0);

  const valid = await createOtp();
  assert.equal(await OtpDeliveryService.deliver(valid), "SENT");
  assert.equal(await statusOf(valid.otpCodeId), "SENT");
  assert.equal(sent[0].expiresInSeconds, 120, "thư ghi 2 phút, không ghi 119 giây");
  await OtpDeliveryService.deliver(await createOtp({ expiresAt: new Date(Date.now() + 40_000) }));
  assert.ok(sent[1].expiresInSeconds <= 40, "gửi muộn thì thư ghi đúng thời gian còn lại");
});

test("worker và đường gửi thẳng cùng gửi một mã: chỉ một thư được gửi", async () => {
  const sent = recordSends(() => new Promise((resolve) => setTimeout(resolve, 100)));
  const otp = await createOtp();
  const results = await Promise.all([OtpDeliveryService.deliver(otp), OtpDeliveryService.deliver(otp), OtpDeliveryService.deliver(otp)]);
  assert.deepEqual(results.sort(), ["SENT", "SKIPPED", "SKIPPED"]);
  assert.equal(sent.length, 1);
});

test("gửi lỗi thì được thử lại ngay; nơi gửi dừng giữa chừng thì hết thời gian giữ việc nơi khác gửi được", async () => {
  const failed = await createOtp();
  recordSends(async () => { throw new Error("mail lỗi"); });
  await assert.rejects(() => OtpDeliveryService.deliver(failed), /mail lỗi/);
  assert.equal(await statusOf(failed.otpCodeId), "FAILED");
  recordSends();
  assert.equal(await OtpDeliveryService.deliver(failed), "SENT");

  assert.equal(await OtpDeliveryService.deliver(await createOtp({ deliveredAt: new Date() })), "SKIPPED");
  assert.equal(await OtpDeliveryService.deliver(await createOtp({ deliveredAt: new Date(Date.now() - 31_000) })), "SENT");
});

test("hàng đợi đã nhận nhưng worker không chạy: gửi thẳng đúng một lần, việc cũ chạy lại sau đó thì bỏ qua", { skip: !process.env.TEST_REDIS_URL }, async () => {
  const sent = recordSends();
  OtpDeliveryService.fallbackDelayMs = 500;
  // Redis thật, ngăn 15 chỉ dùng cho test này; không bật worker nào.
  process.env.REDIS_URL = new URL("/15", process.env.TEST_REDIS_URL).toString();
  const queue = getBackgroundQueue();
  try {
    const result = await AuthOtpService.sendOtp("otp-ket@example.test", "BOOK_APPOINTMENT", "127.0.0.9");
    const job = await queue.getJob(`otp-${result.id}`);
    assert.equal(job?.data.type, "SEND_OTP", "mã phải nằm trong hàng đợi");
    assert.equal(result.deliveryStatus, "PENDING");
    await waitFor(async () => (await statusOf(result.id)) === "SENT");
    assert.equal(await statusOf(result.id), "SENT");

    const { sealedOtp, otpCodeId, email, purpose } = job!.data as Extract<BackgroundJobData, { type: "SEND_OTP" }>;
    assert.equal(await OtpDeliveryService.deliver({ otpCodeId, email, purpose, otp: unsealOtp(sealedOtp) }), "SKIPPED");
    assert.equal(sent.length, 1);
  } finally {
    await queue.obliterate({ force: true });
    await queue.close();
    process.env.REDIS_URL = "";
  }
});
