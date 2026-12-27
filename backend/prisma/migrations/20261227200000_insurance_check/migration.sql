-- Kết quả đối chiếu thẻ BHYT tại quầy tiếp nhận. Cột mới đều để trống được: lịch cũ coi như chưa đối chiếu.
ALTER TABLE "AppointmentPatientInfo"
  ADD COLUMN "insuranceCheckedAt" TIMESTAMP(3),
  ADD COLUMN "insuranceCheckedByName" TEXT,
  ADD COLUMN "insuranceValidUntil" DATE,
  ADD COLUMN "insuranceRejectReason" TEXT;
