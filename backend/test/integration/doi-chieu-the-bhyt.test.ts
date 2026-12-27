import { assert, authCookie, createDashboardUser, createPayableInvoice, dashboardHeaders, http, loginPatient, prisma, test } from "./support/context.js";

test("đối chiếu thẻ BHYT: chưa đối chiếu thì chưa giảm trừ, đổi mã thì phải đối chiếu lại, người khám thấy đúng tình trạng", async () => {
  const staff = await createDashboardUser("STAFF", "0900000777");
  const headers = dashboardHeaders(await authCookie(staff.id, "STAFF"));
  const { invoice, appointment, authorization } = await createPayableInvoice({ bookingCode: "BHYT-CHECK" });
  const day = appointment.appointmentDate.toISOString().slice(0, 10);
  const info = () => prisma.appointmentPatientInfo.findUniqueOrThrow({ where: { appointmentId: appointment.id } });
  const check = (body: object) => http.request(`/api/v1/dashboard/appointments/${appointment.id}/insurance-check`, { method: "PATCH", headers, body });
  const discount = (value: number) => http.request(`/api/v1/dashboard/invoices/${invoice.id}`, { method: "PATCH", headers, body: { bhytDiscount: value } });
  await prisma.appointmentPatientInfo.update({ where: { appointmentId: appointment.id }, data: { hasBHYT: true, healthInsuranceCode: "DN4010123456789" } });

  const early = await discount(50_000);
  assert.equal(early.status, 409);
  assert.equal(early.body.code, "INSURANCE_NOT_VERIFIED");

  assert.equal((await check({ accepted: true, healthInsuranceCode: "12345678", validUntil: "2099-12-31" })).status, 400);
  assert.equal((await check({ accepted: true, healthInsuranceCode: "DN4010123456789", validUntil: "2001-01-01" })).status, 400);
  assert.equal((await info()).insuranceCheckedAt, null);

  // Hạn thẻ đúng ngày khám vẫn dùng được; mã gõ có dấu cách được chuẩn hóa.
  const accepted = await check({ accepted: true, healthInsuranceCode: "dn4 0101 2345 6789", validUntil: day });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.equal(accepted.body.data.insuranceStatus, "VERIFIED");
  assert.equal(accepted.body.data.insuranceCoverageRate, 80);
  assert.equal(accepted.body.data.insuranceCheckedByName, staff.fullName);
  assert.equal((await info()).healthInsuranceCode, "DN4010123456789");
  assert.equal(await prisma.auditLog.count({ where: { targetId: appointment.id, action: { contains: "INSURANCE_CHECKED" } } }), 1);

  assert.equal((await discount(50_000)).status, 200);
  const blocked = await check({ accepted: false, rejectReason: "Không mang thẻ" });
  assert.equal(blocked.body.code, "INVOICE_HAS_INSURANCE");
  assert.equal((await discount(0)).status, 200);
  const rejected = await check({ accepted: false, rejectReason: "Không mang thẻ" });
  assert.equal(rejected.body.data.insuranceStatus, "REJECTED");
  assert.equal((await discount(50_000)).status, 409);

  // Người khám thấy tình trạng và lý do, không thấy tên nhân viên đối chiếu.
  const mine = await http.request(`/api/v1/me/appointments/${appointment.id}`, { headers: { authorization } });
  assert.equal(mine.status, 200, JSON.stringify(mine.body));
  assert.equal(mine.body.data.insuranceStatus, "REJECTED");
  assert.equal(mine.body.data.insuranceRejectReason, "Không mang thẻ");
  assert.equal(JSON.stringify(mine.body).includes("insuranceCheckedByName"), false);

  // Thu tiền xong thì kết quả đối chiếu khóa lại.
  await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "PAID" } });
  assert.equal((await check({ accepted: true, healthInsuranceCode: "DN4010123456789", validUntil: "2099-12-31" })).status, 409);

  // Chưa có hóa đơn: sửa mã thẻ ở thông tin tiếp nhận thì kết quả đối chiếu cũ bị bỏ, sửa chỗ khác thì giữ.
  await prisma.invoice.delete({ where: { id: invoice.id } });
  const edit = (body: object) => http.request(`/api/v1/dashboard/appointments/${appointment.id}/patient-info`, { method: "PATCH", headers, body });
  assert.equal((await edit({ address: "Quận 1" })).body.data.insuranceStatus, "REJECTED");
  const moved = await edit({ hasBHYT: true, healthInsuranceCode: "0123456789" });
  assert.equal(moved.status, 200, JSON.stringify(moved.body));
  assert.equal(moved.body.data.insuranceStatus, "UNCHECKED");
});

test("mã thẻ BHYT sai hình thức bị chặn khi khai hồ sơ", async () => {
  const user = await prisma.user.create({ data: { fullName: "Người khai thẻ", email: "khai-the@example.com", phone: "0900000778", role: "PATIENT", isEmailVerified: true } });
  const auth = await loginPatient(user.email!);
  const headers = { authorization: `Bearer ${auth.accessToken}` };
  const save = (healthInsuranceCode: string) => http.request("/api/v1/me", { method: "PATCH", headers, body: { hasBHYT: true, healthInsuranceCode } });
  const wrong = await save("AA999999");
  assert.equal(wrong.status, 400);
  assert.match(JSON.stringify(wrong.body), /2 chữ và 13 số/);
  assert.equal((await save("dn4 010123456789")).status, 200);
  assert.equal((await prisma.patientProfile.findUniqueOrThrow({ where: { userId: user.id } })).healthInsuranceCode, "DN4010123456789");
});

test("hồ sơ bản thân và người thân: có thẻ phải có mã, nội dung sức khỏe mới phải có đồng ý một lần", async () => {
  const user = await prisma.user.create({ data: { fullName: "Người khai hồ sơ", email: "khai-ho-so@example.com", phone: "0900000779", role: "PATIENT", isEmailVerified: true } });
  const auth = await loginPatient(user.email!);
  const headers = { authorization: `Bearer ${auth.accessToken}` };
  const created = await http.request("/api/v1/me/dependents", { method: "POST", headers, body: { fullName: "Trần Bé Mẫu", relationship: "CHILD", gender: "FEMALE", consentConfirmed: true } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.data.consentVersion, "v1");

  for (const path of ["/api/v1/me", `/api/v1/me/dependents/${created.body.data.id}`]) {
    const save = (body: object) => http.request(path, { method: "PATCH", headers, body });
    assert.equal((await save({ hasBHYT: true })).body.code, "INSURANCE_CODE_REQUIRED", path);
    assert.equal((await save({ healthInsuranceCode: "DN4010123456789", registeredHospital: "Trạm y tế" })).status, 200, path);
    assert.equal((await save({ healthInsuranceCode: null })).body.code, "INSURANCE_CODE_REQUIRED", path);
    assert.equal((await save({ allergies: "Tôm" })).body.code, "HEALTH_CONSENT_REQUIRED", path);
    assert.equal((await save({ allergies: "Tôm", healthConsent: true })).status, 200, path);
    assert.equal((await save({ familyHistory: "Không có" })).status, 200, path);
    assert.equal((await save({ hasBHYT: false })).status, 200, path);
  }
  const self = await prisma.patientProfile.findUniqueOrThrow({ where: { userId: user.id } });
  const relative = await prisma.dependentProfile.findUniqueOrThrow({ where: { id: created.body.data.id } });
  for (const row of [self, relative]) {
    assert.deepEqual([row.hasBHYT, row.healthInsuranceCode, row.registeredHospital, row.allergies, row.familyHistory], [false, null, null, "Tôm", "Không có"]);
  }
  assert.equal(relative.consentVersion, "2026-11");
});
