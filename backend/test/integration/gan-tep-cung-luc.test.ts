import { assert, authCookie, createStoredAppointment, dashboardHeaders, fixture, http, prisma, test } from "./support/context.js";
import BannerService from "../../src/services/banner.service.js";

// Tệp và nội dung dùng tệp được lưu trong cùng một lần: hoặc lưu cả hai, hoặc báo lỗi và chưa lưu gì.

let serial = 0;
const createAsset = (folder: string, owner?: { ownerType: "MEDICAL_RESULT" | "BANNER"; ownerId: string }) => {
  serial += 1;
  const name = `gan-tep-${Date.now()}-${serial}`;
  return prisma.mediaAsset.create({
    data: { url: `https://res.cloudinary.com/demo/raw/authenticated/${name}.pdf`, publicId: name, folder, ...(owner ? { ...owner, isUsed: true } : {}) },
  });
};

test("kết quả cận lâm sàng dùng tệp đã gắn nơi khác: báo lỗi và không lưu dở; tệp không đổi thì vẫn sửa được", async () => {
  const appointment = await createStoredAppointment({ status: "CHECKED_IN", bookingCode: "BK-GAN-TEP", timeSlotId: fixture.slotOne.id, phone: "0955700991" });
  await prisma.appointment.update({ where: { id: appointment.id }, data: { status: "IN_PROGRESS" } });
  const record = await prisma.medicalRecord.create({
    data: { recordCode: "MR-GAN-TEP", appointmentId: appointment.id, patientId: appointment.patientId, doctorId: fixture.doctorOne.id },
  });
  const folder = (await import("../../src/services/mediaAsset.service.js")).MEDICAL_FOLDER;
  const taken = await createAsset(folder, { ownerType: "MEDICAL_RESULT", ownerId: "ho-so-khac" });
  const free = await createAsset(folder);
  const headers = dashboardHeaders(await authCookie(fixture.doctorOneUser.id, "DOCTOR"));
  const path = `/api/v1/dashboard/medical-records/${record.id}`;

  const refused = await http.request(`${path}/lab-results`, { method: "POST", headers, body: { testName: "Công thức máu", fileUrl: taken.url } });
  assert.equal(refused.status, 409, JSON.stringify(refused.body));
  assert.equal(refused.body.code, "MEDICAL_FILE_IN_USE");
  assert.equal(await prisma.labResult.count({ where: { medicalRecordId: record.id } }), 0);

  const refusedUpdate = await http.request(path, { method: "PATCH", headers, body: { symptoms: "Đau đầu", resultPdfUrl: taken.url } });
  assert.equal(refusedUpdate.status, 409);
  assert.equal((await prisma.medicalRecord.findUniqueOrThrow({ where: { id: record.id } })).symptoms, null);

  const saved = await http.request(`${path}/lab-results`, { method: "POST", headers, body: { testName: "Công thức máu", fileUrl: free.url } });
  assert.equal(saved.status, 201, JSON.stringify(saved.body));
  const lab = await prisma.labResult.findFirstOrThrow({ where: { medicalRecordId: record.id } });
  assert.equal((await prisma.mediaAsset.findUniqueOrThrow({ where: { id: free.id } })).ownerId, lab.id);

  // Hồ sơ cũ có tệp đang đứng tên nơi khác: sửa nội dung khác không bị chặn.
  await prisma.mediaAsset.update({ where: { id: free.id }, data: { ownerId: "ho-so-khac" } });
  const edited = await http.request(`${path}/lab-results/${lab.id}`, { method: "PATCH", headers, body: { conclusion: "Bình thường", fileUrl: free.url } });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
});

test("banner đổi hai ảnh mà một ảnh đang dùng nơi khác: không đổi ảnh nào", async () => {
  const banner = await BannerService.create({ title: "Banner thử", image: "https://example.test/cu.jpg" });
  const free = await createAsset("banners");
  const taken = await createAsset("banners", { ownerType: "BANNER", ownerId: "banner-khac" });
  await assert.rejects(BannerService.update(banner.id, { title: "Tên mới", imageAssetId: free.id, mobileImageAssetId: taken.id }), /đã được sử dụng/);
  assert.equal((await prisma.banner.findUniqueOrThrow({ where: { id: banner.id } })).title, "Banner thử");
  assert.equal((await prisma.mediaAsset.findUniqueOrThrow({ where: { id: free.id } })).isUsed, false);
  await prisma.banner.delete({ where: { id: banner.id } });
});
