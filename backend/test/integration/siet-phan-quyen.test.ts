import { assert, authCookie, createDashboardUser, createStoredAppointment, dashboardCall, fixture, prisma, test } from "./support/context.js";

// Việc của bác sĩ không làm thay được, và người viết hoặc người không có quyền duyệt không đưa nội dung ra công khai.

const staffCookie = async (phone: string) => authCookie((await createDashboardUser("STAFF", phone)).id, "STAFF");

test("nhân viên không bắt đầu khám thay bác sĩ; bác sĩ của lịch thì được", async () => {
  const appointment = await createStoredAppointment({ status: "CHECKED_IN", bookingCode: "QUYEN-BAT-DAU" });
  const path = `/api/v1/dashboard/appointments/${appointment.id}/start`;

  assert.equal((await dashboardCall("PATCH", path, await staffCookie("0900000201"))).status, 403);
  assert.equal((await dashboardCall("PATCH", path, await authCookie(fixture.adminUser.id, "ADMIN"))).status, 403);
  assert.equal(await prisma.medicalRecord.count({ where: { appointmentId: appointment.id } }), 0);

  assert.equal((await dashboardCall("PATCH", path, await authCookie(fixture.doctorOneUser.id, "DOCTOR"))).status, 200);
});

test("lịch đang khám chỉ quản trị hủy được", async () => {
  const appointment = await createStoredAppointment({ status: "CHECKED_IN", bookingCode: "QUYEN-HUY-KHAM" });
  await prisma.appointment.update({ where: { id: appointment.id }, data: { status: "IN_PROGRESS" } });
  const path = `/api/v1/dashboard/appointments/${appointment.id}/cancel`;
  const body = { reason: "Người khám xin dừng" };

  for (const cookie of [await staffCookie("0900000202"), await authCookie(fixture.doctorOneUser.id, "DOCTOR")]) {
    const refused = await dashboardCall("PATCH", path, cookie, body);
    assert.equal(refused.status, 409, JSON.stringify(refused.body));
    assert.equal(refused.body.code, "APPOINTMENT_IN_EXAM");
  }
  assert.equal((await dashboardCall("PATCH", path, await authCookie(fixture.adminUser.id, "ADMIN"), body)).status, 200);
});

test("bác sĩ đã sửa nội dung bài của người khác thì không tự duyệt được, bác sĩ khác duyệt được", async () => {
  const [admin, one, two] = [await authCookie(fixture.adminUser.id, "ADMIN"), await authCookie(fixture.doctorOneUser.id, "DOCTOR"), await authCookie(fixture.doctorTwoUser.id, "DOCTOR")];
  const created = await dashboardCall("POST", "/api/v1/dashboard/articles", admin, { title: "Bài thử phân quyền", content: "Nội dung ban đầu. ".repeat(30) });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const path = `/api/v1/dashboard/articles/${created.body.data.id}`;
  assert.equal((await dashboardCall("GET", path, one)).body.data.writtenByMe, false);

  // Chỉ đổi danh mục thì không tính là sửa nội dung.
  const renamed = await dashboardCall("PATCH", path, one, { category: "Dinh dưỡng" });
  assert.equal(renamed.body.data.writtenByMe, false);
  const edited = await dashboardCall("PATCH", path, one, { content: "Nội dung bác sĩ một viết lại. ".repeat(30) });
  assert.equal(edited.body.data.writtenByMe, true);

  const seen = { updatedAt: edited.body.data.updatedAt };
  assert.equal((await dashboardCall("POST", `${path}/review`, one, seen)).status, 403);
  assert.equal((await dashboardCall("POST", `${path}/review`, two, seen)).status, 200);
});

test("nhân viên sửa phí khám được nhưng không đổi hay xóa phần giới thiệu công khai của bác sĩ", async () => {
  const staff = await staffCookie("0900000203");
  const path = `/api/v1/dashboard/doctors/${fixture.doctorOne.id}`;
  await prisma.doctorProfile.update({ where: { id: fixture.doctorOne.id }, data: { bio: "Giới thiệu đã duyệt" } });

  assert.equal((await dashboardCall("PATCH", path, staff, { consultationFee: 210000 })).status, 200);
  // Gửi lại đúng nội dung cũ thì không tính là đổi.
  assert.equal((await dashboardCall("PATCH", path, staff, { bio: "Giới thiệu đã duyệt", motto: null, expertise: [] })).status, 200);
  for (const change of [{ bio: "Nhân viên tự viết" }, { bio: null }, { motto: "Câu mới" }, { memberships: ["Hội mới"] }]) {
    const refused = await dashboardCall("PATCH", path, staff, change);
    assert.equal(refused.status, 403, JSON.stringify(change));
    assert.equal(refused.body.code, "PROFILE_REVIEW_REQUIRED");
  }
  assert.equal((await prisma.doctorProfile.findUniqueOrThrow({ where: { id: fixture.doctorOne.id } })).bio, "Giới thiệu đã duyệt");
  assert.equal((await dashboardCall("PATCH", path, await authCookie(fixture.adminUser.id, "ADMIN"), { bio: "Quản trị sửa" })).status, 200);
});
