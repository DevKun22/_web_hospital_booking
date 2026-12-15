import { readFileSync } from "node:fs";
import path from "node:path";
import { activeDatabaseSchema, assert, prisma, test } from "./support/context.js";

const sql = readFileSync(path.resolve("prisma/migrations/20261215093000_normalize_doctor_public_wording/migration.sql"), "utf8")
  .replaceAll('"DoctorProfile"', `"${activeDatabaseSchema}"."DoctorProfile"`);

test("chuẩn hóa câu mẫu cũ trong nội dung bác sĩ và chạy lại an toàn", async () => {
  const doctor = await prisma.doctorProfile.findFirstOrThrow();
  await prisma.doctorProfile.update({ where: { id: doctor.id }, data: {
    bio: "Bác sĩ giải thích để người bệnh yên tâm tái khám.",
    motto: "Lắng nghe người bệnh là bước đầu của điều trị.",
  } });
  await prisma.$executeRawUnsafe(sql);
  const updated = await prisma.doctorProfile.findUniqueOrThrow({ where: { id: doctor.id } });
  assert.equal(updated.bio, "Bác sĩ giải thích để mỗi lần tái khám được an tâm hơn.");
  assert.equal(updated.motto, "Lắng nghe là bước đầu của điều trị.");
  assert.equal(await prisma.$executeRawUnsafe(sql), 0);
});

test("nội dung bác sĩ khác câu mẫu giữ nguyên sau migration", async () => {
  const doctor = await prisma.doctorProfile.findFirstOrThrow();
  await prisma.doctorProfile.update({ where: { id: doctor.id }, data: {
    bio: "Giải thích rõ từng bước khám và hướng dẫn tái khám.",
    motto: "Tận tâm trong từng buổi khám.",
  } });
  await prisma.$executeRawUnsafe(sql);
  const updated = await prisma.doctorProfile.findUniqueOrThrow({ where: { id: doctor.id } });
  assert.equal(updated.bio, "Giải thích rõ từng bước khám và hướng dẫn tái khám.");
  assert.equal(updated.motto, "Tận tâm trong từng buổi khám.");
});
