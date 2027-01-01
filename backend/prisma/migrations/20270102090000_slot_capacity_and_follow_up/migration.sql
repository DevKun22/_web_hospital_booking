-- Khung giờ nhận nhiều người: số chỗ đặt ở ca làm việc, chép sang từng khung giờ. Ca và khung giờ cũ giữ một chỗ như trước.
ALTER TABLE "DoctorSchedule" ADD COLUMN "slotCapacity" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ScheduleChangeRequest" ADD COLUMN "slotCapacity" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "DoctorTimeSlot"
  ADD COLUMN "capacity" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "bookedCount" INTEGER NOT NULL DEFAULT 0;

UPDATE "DoctorTimeSlot" AS slot SET "bookedCount" = 1
WHERE EXISTS (SELECT 1 FROM "Appointment" AS appointment WHERE appointment."timeSlotId" = slot."id");

-- Lớp chặn cuối: dù mã có lỗi, số người đặt không bao giờ vượt số chỗ.
ALTER TABLE "DoctorTimeSlot"
  ADD CONSTRAINT "DoctorTimeSlot_seats_check" CHECK ("capacity" >= 1 AND "bookedCount" >= 0 AND "bookedCount" <= "capacity");

DROP INDEX "Appointment_timeSlotId_key";
ALTER TABLE "Appointment"
  ADD COLUMN "queueNumber" INTEGER,
  ADD COLUMN "followUpRecordId" TEXT;
CREATE UNIQUE INDEX "Appointment_timeSlotId_queueNumber_key" ON "Appointment"("timeSlotId", "queueNumber");
CREATE INDEX "Appointment_followUpRecordId_idx" ON "Appointment"("followUpRecordId");

-- Hẹn tái khám: bác sĩ ghi trong hồ sơ khám, lịch tái khám trỏ về hồ sơ đó.
ALTER TABLE "MedicalRecord"
  ADD COLUMN "followUpDate" DATE,
  ADD COLUMN "followUpNote" TEXT;
ALTER TABLE "Appointment"
  ADD CONSTRAINT "Appointment_followUpRecordId_fkey" FOREIGN KEY ("followUpRecordId") REFERENCES "MedicalRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;
