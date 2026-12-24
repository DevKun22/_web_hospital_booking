import { assert, bookingBody, emailOf, fixture, http, loginPatient, prisma, test } from "./support/context.js";

type Headers = Record<string, string>;
const post = (path: string, body: unknown, headers?: Headers) => http.request(path, { method: "POST", body, ...(headers ? { headers } : {}) });
const book = (body: unknown, headers?: Headers) => post("/api/v1/appointments", body, headers);
const verify = (id: string, otp: string, extra: object = {}) => post(`/api/v1/appointments/${id}/verify-otp`, { otp, ...extra });

const createOwner = (phone: string) =>
  prisma.user.create({
    data: {
      fullName: "Nguyễn Văn Chủ",
      phone,
      email: emailOf(phone),
      role: "PATIENT",
      isEmailVerified: true,
      patientProfile: { create: { gender: "MALE", dateOfBirth: new Date("1995-05-20T00:00:00.000Z"), allergies: "Penicillin" } },
    },
  });
const readOwner = (phone: string) => prisma.user.findUniqueOrThrow({ where: { email: emailOf(phone) }, include: { patientProfile: true } });

test("khách dùng email của mình đặt cho người khác: lịch ghi đúng người đi khám, tài khoản và hồ sơ giữ nguyên", async () => {
  const phone = "0955911004";
  await createOwner(phone);
  const booking = await book({
    ...bookingBody({ phone }), patientName: "Trần Thị Mẹ", gender: "FEMALE", dateOfBirth: "1960-01-01", address: "Địa chỉ của mẹ", allergies: "Hải sản", healthConsent: true,
  });
  assert.equal((await verify(booking.body.data.appointmentId, booking.body.data.debugOtp)).status, 200);

  const owner = await readOwner(phone);
  assert.equal(owner.fullName, "Nguyễn Văn Chủ");
  assert.equal(owner.patientProfile?.gender, "MALE");
  assert.equal(owner.patientProfile?.allergies, "Penicillin");
  assert.equal(owner.patientProfile?.address, null, "ô trống của chủ tài khoản cũng không nhận thông tin của người khác");
  const visit = await prisma.appointment.findUniqueOrThrow({ where: { id: booking.body.data.appointmentId }, include: { patientInfo: true } });
  assert.equal(visit.patientName, "Trần Thị Mẹ");
  assert.equal(visit.patientInfo?.allergies, "Hải sản");
});

test("khách đặt cho chính mình: chỉ bổ sung ô còn trống, tên viết không dấu vẫn là một người", async () => {
  const phone = "0955911007";
  await createOwner(phone);
  const booking = await book({ ...bookingBody({ phone }), patientName: "nguyen van  chu", address: "Địa chỉ mới", allergies: "Hải sản", healthConsent: true });
  assert.equal((await verify(booking.body.data.appointmentId, booking.body.data.debugOtp)).status, 200);
  const owner = await readOwner(phone);
  assert.equal(owner.fullName, "Nguyễn Văn Chủ");
  assert.equal(owner.patientProfile?.allergies, "Penicillin");
  assert.equal(owner.patientProfile?.address, "Địa chỉ mới");
});

test("người đang đăng nhập sửa thông tin của mình khi đặt thì hồ sơ được cập nhật", async () => {
  const phone = "0955911008";
  await createOwner(phone);
  const { accessToken } = await loginPatient(phone);
  const booking = await book({ ...bookingBody({ phone }), patientName: "Nguyễn Văn Chủ", allergies: "Penicillin, hải sản", healthConsent: true }, { Authorization: `Bearer ${accessToken}` });
  assert.equal(booking.status, 201);
  assert.equal((await readOwner(phone)).patientProfile?.allergies, "Penicillin, hải sản");
});

test("nhập lại đúng mã sau khi mất phản hồi: nhận lại lịch đã xác nhận, không cấp thêm phiên; mã sai vẫn bị từ chối", async () => {
  const booking = await book(bookingBody({ phone: "0955911001" }));
  const { appointmentId, debugOtp } = booking.body.data;
  assert.equal((await verify(appointmentId, debugOtp)).status, 200);
  const sessions = await prisma.authSession.count();

  const again = await verify(appointmentId, debugOtp, { issueSession: true, platform: "android", deviceId: "device-test-2" });
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.equal(again.body.data.id, appointmentId);
  assert.equal(again.body.data.status, "CONFIRMED");
  assert.equal(again.body.data.session, undefined);
  assert.equal(await prisma.authSession.count(), sessions);

  const wrong = await verify(appointmentId, debugOtp === "000000" ? "111111" : "000000");
  assert.equal(wrong.status, 400);

  await prisma.appointment.update({ where: { id: appointmentId }, data: { confirmedAt: new Date(Date.now() - 20 * 60_000) } });
  assert.equal((await verify(appointmentId, debugOtp)).status, 400, "quá 15 phút thì mã cũ không còn tác dụng");
});

test("người đang đăng nhập gửi lại yêu cầu vừa thành công: nhận lại đúng lịch đó; người khác vẫn bị từ chối", async () => {
  for (const phone of ["0955911005", "0955911006"]) await createOwner(phone);
  const mine = { Authorization: `Bearer ${(await loginPatient("0955911005")).accessToken}` };
  const other = { Authorization: `Bearer ${(await loginPatient("0955911006")).accessToken}` };
  const first = await book(bookingBody({ phone: "0955911005" }), mine);
  const again = await book(bookingBody({ phone: "0955911005" }), mine);
  assert.equal(first.status, 201);
  assert.equal(again.status, 201, JSON.stringify(again.body));
  assert.equal(again.body.data.appointmentId, first.body.data.appointmentId);
  assert.equal(again.body.data.appointment.status, "CONFIRMED");
  assert.equal(await prisma.appointment.count({ where: { timeSlotId: fixture.slotOne.id } }), 1);
  const refused = await book(bookingBody({ phone: "0955911006" }), other);
  assert.equal(refused.status, 409);
  assert.equal(refused.body.code, "SLOT_UNAVAILABLE");
});
