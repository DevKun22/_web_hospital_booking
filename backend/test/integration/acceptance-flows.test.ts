import { assert, authCookie, bookingBody, createDashboardUser, createMedicineViaApi, dashboardHeaders, fixture, http, isoDateFromToday, loginPatient, prisma, test } from "./support/context.js";

// Luồng 1 của Bản cam kết sản phẩm (mục 4.1): một lần khám đi trọn qua API, mỗi bước do đúng vai trò thực hiện.
test("MET-03 luồng 1: đặt lịch, tiếp đón, khám, kê đơn, thanh toán, cấp phát thuốc và xem kết quả", async () => {
  const phone = "0986767676";
  const staff = await createDashboardUser("STAFF", "0900000101");
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000102");
  const staffCookie = await authCookie(staff.id, "STAFF");
  const pharmacistCookie = await authCookie(pharmacist.id, "PHARMACIST");
  const doctorCookie = await authCookie(fixture.doctorOneUser.id, "DOCTOR");
  const call = (cookie: string, path: string, method = "GET", body?: unknown) =>
    http.request(`/api/v1/dashboard${path}`, { method, headers: dashboardHeaders(cookie), body });

  // Kho: hai lô, lô nhập sau hết hạn sớm hơn.
  const medicine = await createMedicineViaApi(pharmacistCookie, { code: "NT-L1", name: "Thuốc nghiệm thu", unitPrice: 5000 });
  for (const [batchNumber, quantity, days] of [["XA", 10, 400], ["GAN", 4, 100]] as const) {
    const received = await call(pharmacistCookie, `/pharmacy/medicines/${medicine.id}/receipts`, "POST", { quantity, batchNumber, expiryDate: isoDateFromToday(days) });
    assert.equal(received.status, 201);
  }

  // 1. Khách đặt lịch và xác nhận bằng OTP.
  const booking = await http.request("/api/v1/appointments", { method: "POST", body: bookingBody({ phone }) });
  assert.equal(booking.status, 201);
  const appointmentId = booking.body.data.appointmentId as string;
  const verified = await http.request(`/api/v1/appointments/${appointmentId}/verify-otp`, { method: "POST", body: { otp: booking.body.data.debugOtp } });
  assert.equal(verified.body.data.status, "CONFIRMED");
  const headers = { authorization: `Bearer ${(await loginPatient(phone)).accessToken}` };
  const mine = async (path: string) => {
    const response = await http.request(`/api/v1/me${path}`, { headers });
    assert.equal(response.status, 200, path);
    return response.body.data;
  };

  // 2. Nhân viên tiếp đón, bác sĩ bắt đầu khám.
  const checkedIn = await call(staffCookie, `/appointments/${appointmentId}/check-in`, "PATCH");
  assert.equal(checkedIn.body.data.status, "CHECKED_IN");
  const started = await call(doctorCookie, `/appointments/${appointmentId}/start`, "PATCH");
  assert.equal(started.body.data.status, "IN_PROGRESS");

  // 3. Bác sĩ ghi kết quả, kê đơn, phát hành và hoàn thành khám.
  const record = await prisma.medicalRecord.findUniqueOrThrow({ where: { appointmentId }, select: { id: true } });
  const written = await call(doctorCookie, `/medical-records/${record.id}`, "PATCH", { symptoms: "Ho nhẹ", diagnosis: "Theo dõi viêm họng", treatment: "Dùng thuốc theo đơn" });
  assert.equal(written.status, 200);
  const drafted = await call(doctorCookie, `/medical-records/${record.id}/prescription`, "POST", {
    items: [{ medicineId: medicine.id, medicineName: "Thuốc nghiệm thu", dosage: "1 viên", frequency: "2 lần/ngày", duration: "3 ngày", quantity: 6, unit: "viên" }],
  });
  assert.equal(drafted.status, 201);
  const prescriptionId = drafted.body.data.id as string;
  assert.equal((await call(doctorCookie, `/prescriptions/${prescriptionId}/issue`, "PATCH")).body.data.status, "ISSUED");
  assert.equal((await call(doctorCookie, `/appointments/${appointmentId}/complete`, "PATCH")).body.data.status, "COMPLETED");

  // 4. Hóa đơn tự lập và có tiền thuốc. Chưa trả tiền thì chưa được cấp thuốc, kho giữ nguyên.
  const invoice = await prisma.invoice.findUniqueOrThrow({ where: { appointmentId }, include: { items: true } });
  assert.equal(invoice.status, "UNPAID");
  assert.equal(invoice.items.find((line) => line.type === "MEDICINE")?.amount, 30000);
  assert.equal(invoice.items.reduce((sum, line) => sum + line.amount, 0), invoice.totalAmount);
  assert.equal((await mine(`/prescriptions/${prescriptionId}`)).state, "UNPAID");
  const dispense = () => call(pharmacistCookie, `/pharmacy/prescriptions/${prescriptionId}/dispense`, "POST", { confirmed: true });
  assert.equal((await dispense()).status, 409);
  const stock = async () => (await prisma.medicine.findUniqueOrThrow({ where: { id: medicine.id } })).stockQuantity;
  assert.equal(await stock(), 14);

  // 5. Nhân viên thu tiền: đơn chuyển sang chờ nhận, kết quả khám được công bố.
  const paid = await call(staffCookie, `/invoices/${invoice.id}/pay`, "PATCH", { paymentMethod: "CASH" });
  assert.equal(paid.body.data.status, "PAID");
  const waiting = await mine(`/appointments/${appointmentId}`);
  assert.deepEqual(waiting.related.todos.map((todo: { kind: string }) => todo.kind), ["PICKUP"]);

  // 6. Dược sĩ cấp thuốc: lô gần hết hạn trước, phần còn lại lấy lô sau.
  assert.equal((await dispense()).status, 200);
  const batches = await prisma.stockBatch.findMany({ where: { medicineId: medicine.id }, orderBy: { batchNumber: "asc" } });
  assert.deepEqual(batches.map((batch) => [batch.batchNumber, batch.quantity]), [["GAN", 0], ["XA", 8]]);
  assert.equal(await stock(), 8);

  // 7. Người khám xem kết quả, đơn thuốc, hóa đơn: cùng một lần khám, không còn việc nào phải làm.
  const visit = await mine(`/appointments/${appointmentId}`);
  assert.equal(visit.status, "COMPLETED");
  assert.deepEqual(visit.related.todos, []);
  assert.deepEqual(visit.related.links.map((link: { kind: string }) => link.kind), ["appointment", "record", "prescriptions", "invoice"]);
  assert.equal((await mine(`/medical-records/${record.id}`)).diagnosis, "Theo dõi viêm họng");
  assert.equal((await mine(`/prescriptions/${prescriptionId}`)).state, "DISPENSED");
  assert.equal((await mine(`/invoices/${invoice.id}`)).status, "PAID");
});
