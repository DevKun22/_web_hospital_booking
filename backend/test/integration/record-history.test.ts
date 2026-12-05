import { assert, authCookie, createDashboardUser, dashboardCall, fixture, prisma, test } from "./support/context.js";

// "Lần khám trước" chỉ được trả hồ sơ của đúng người khám: người thân dùng chung tài khoản với chủ tài khoản.

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

test("previous visits stay with the same person and within the doctor's own records", async () => {
  const owner = await prisma.user.create({
    data: { fullName: "Chủ Tài Khoản", email: "history-owner@example.test", phone: "0955900001", role: "PATIENT", isEmailVerified: true },
  });
  const child = await prisma.dependentProfile.create({ data: { ownerId: owner.id, fullName: "Con Của Chủ", relationship: "CHILD" } });

  const visit = async (code: string, date: string, options: { name?: string; dependentProfileId?: string; doctorId?: string } = {}) => {
    const appointment = await prisma.appointment.create({
      data: {
        bookingCode: code,
        appointmentDate: day(date),
        startTime: "08:00",
        endTime: "08:30",
        status: "COMPLETED",
        patientName: options.name ?? owner.fullName,
        patientPhone: owner.phone!,
        patientEmail: owner.email,
        patientInfo: { create: {} },
        patientId: owner.id,
        dependentProfileId: options.dependentProfileId,
        doctorId: options.doctorId ?? fixture.doctorOne.id,
        departmentId: fixture.department.id,
        estimatedPrice: 300000,
        finalAmount: 300000,
      },
    });
    return prisma.medicalRecord.create({
      data: { recordCode: `HS-${code}`, appointmentId: appointment.id, patientId: owner.id, doctorId: options.doctorId ?? fixture.doctorOne.id },
    });
  };

  const oldest = await visit("HIS-SELF-1", "2026-03-01");
  const older = await visit("HIS-SELF-2", "2026-05-01", { name: "chủ tài khoản" });
  const current = await visit("HIS-SELF-3", "2026-07-01");
  await visit("HIS-SELF-LATER", "2026-09-01");
  await visit("HIS-OTHER-NAME", "2026-04-01", { name: "Người Khác Đặt Hộ" });
  const childOld = await visit("HIS-CHILD-1", "2026-02-01", { name: child.fullName, dependentProfileId: child.id });
  const childNow = await visit("HIS-CHILD-2", "2026-06-01", { name: child.fullName, dependentProfileId: child.id });
  await visit("HIS-OTHER-DOCTOR", "2026-01-01", { doctorId: fixture.doctorTwo.id });

  const doctor = await authCookie(fixture.doctorOneUser.id, "DOCTOR");
  const previous = async (recordId: string, cookie = doctor) => {
    const response = await dashboardCall("GET", `/api/v1/dashboard/medical-records?previousOf=${recordId}`, cookie);
    return { status: response.status, ids: (response.body.data?.items ?? []).map((item: { id: string }) => item.id) };
  };

  assert.deepEqual((await previous(current.id)).ids, [older.id, oldest.id]);
  assert.deepEqual((await previous(childNow.id)).ids, [childOld.id]);

  // Bác sĩ khác không mở được lịch sử qua mã hồ sơ không phải của mình.
  const otherDoctor = await authCookie(fixture.doctorTwoUser.id, "DOCTOR");
  assert.equal((await previous(current.id, otherDoctor)).status, 404);

  const staff = await createDashboardUser("STAFF", "0900000901");
  assert.equal((await previous(current.id, await authCookie(staff.id, "STAFF"))).status, 403);
});
