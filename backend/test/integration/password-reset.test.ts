import { assert, fixture, http, prisma, settleBackgroundWork, test } from "./support/context.js";

const BASE = "/api/v1/auth/dashboard";
const post = (path: string, body: Record<string, unknown>) => http.request(`${BASE}${path}`, { method: "POST", body });
const NEW_PASSWORD = "mat-khau-moi-1";

/** Xin mã rồi nhập đúng mã; trả giấy phép đặt mật khẩu. */
const permitFor = async (email: string) => {
  const asked = await post("/password-reset", { email });
  assert.equal(asked.status, 200);
  const verified = await post("/password-reset/verify", { email, otp: asked.body.data.debugOtp });
  assert.equal(verified.status, 200);
  return { token: verified.body.data.resetToken as string, otp: asked.body.data.debugOtp as string };
};
const signIn = async (email: string, password: string) => {
  const login = await post("/login", { email, password });
  if (login.status !== 200) return login;
  return post("/mobile/verify-otp", { challengeId: login.body.data.challengeId, otp: login.body.data.debugOtp });
};

test("quên mật khẩu: đổi được bằng mã email, đăng xuất mọi nơi, ghi nhật ký, gửi email báo; giấy phép và mã chỉ dùng một lần", async () => {
  const doctor = await prisma.user.findUniqueOrThrow({ where: { id: fixture.doctorOne.userId } });
  const session = await signIn(doctor.email, fixture.password);
  assert.equal(session.status, 200);
  const refreshToken = session.body.data.refreshToken;

  const { token, otp } = await permitFor(doctor.email);
  // Mã đã dùng rồi thì không đổi lấy giấy phép thứ hai.
  assert.equal((await post("/password-reset/verify", { email: doctor.email, otp })).body.code, "PASSWORD_RESET_CODE_INVALID");
  assert.equal((await post("/password-reset/complete", { resetToken: token, newPassword: "ngan" })).status, 400);
  assert.equal((await post("/password-reset/complete", { resetToken: token, newPassword: fixture.password })).body.code, "PASSWORD_UNCHANGED");

  // Hai yêu cầu cùng lúc với một giấy phép: chỉ một yêu cầu đổi được.
  const both = await Promise.all([NEW_PASSWORD, "mat-khau-khac-2"].map((newPassword) => post("/password-reset/complete", { resetToken: token, newPassword })));
  assert.deepEqual(both.map((item) => item.status).sort(), [200, 400]);
  const chosen = both[0].status === 200 ? NEW_PASSWORD : "mat-khau-khac-2";
  assert.equal((await post("/password-reset/complete", { resetToken: token, newPassword: "lan-thu-ba-3" })).body.code, "PASSWORD_RESET_EXPIRED");

  assert.equal((await post("/mobile/refresh", { refreshToken })).status, 401);
  assert.equal((await post("/login", { email: doctor.email, password: fixture.password })).status, 401);
  assert.equal((await post("/login", { email: doctor.email, password: chosen })).status, 429, "còn chờ 60 giây giữa hai mã đăng nhập, tức mật khẩu mới đã đúng");

  assert.equal(await prisma.auditLog.count({ where: { action: "PASSWORD_RESET_BY_EMAIL", targetId: doctor.id } }), 1);
  assert.ok(await prisma.outboxEvent.count({ where: { dedupeKey: { contains: "account-change-notice" } } }));
  await settleBackgroundWork();
});

test("quên mật khẩu: email lạ, người khám, tài khoản khóa nhận cùng câu trả lời và không bao giờ đổi được", async () => {
  await prisma.user.create({ data: { fullName: "Người khám", email: "nguoi-kham@example.test", role: "PATIENT" } });
  const locked = await prisma.user.update({ where: { id: fixture.doctorOne.userId }, data: { isActive: false } });
  const real = await post("/password-reset", { email: fixture.adminUser.email });
  for (const email of ["khong-co@example.test", "nguoi-kham@example.test", locked.email]) {
    const asked = await post("/password-reset", { email });
    assert.equal(asked.status, real.status);
    assert.equal(asked.body.message, real.body.message);
    assert.deepEqual({ ...asked.body.data, debugOtp: undefined }, { ...real.body.data, debugOtp: undefined });
    assert.equal(asked.body.data.debugOtp, undefined);
    const wrong = await post("/password-reset/verify", { email, otp: "123456" });
    assert.equal(wrong.body.code, "PASSWORD_RESET_CODE_INVALID");
  }
  assert.equal((await post("/password-reset/complete", { resetToken: "x".repeat(40), newPassword: NEW_PASSWORD })).body.code, "PASSWORD_RESET_EXPIRED");
});

test("quên mật khẩu: nhập sai mã nhiều lần thì bị khóa, kể cả email không có tài khoản", async () => {
  for (const email of [fixture.adminUser.email, "khong-co@example.test"]) {
    await post("/password-reset", { email });
    const codes: number[] = [];
    for (let i = 0; i < 6; i += 1) codes.push((await post("/password-reset/verify", { email, otp: "000000" })).status);
    assert.deepEqual([codes[0], codes.at(-1)], [400, 429], email);
  }
});
