-- Khoản tiền cổng đã nhận nhưng không ghi được vào hóa đơn (trả trùng, hoặc hóa đơn không còn chờ thanh toán)
-- được đánh dấu bằng cột riêng để hoàn đúng khoản đó, thay cho cờ nằm trong dữ liệu thô của cổng.
CREATE TYPE "SurplusReason" AS ENUM ('DUPLICATE', 'UNAPPLIED');

ALTER TABLE "PaymentTransaction"
  ADD COLUMN "surplusReason" "SurplusReason",
  ADD COLUMN "refundMethod" "PaymentMethod",
  ADD COLUMN "refundReference" TEXT,
  ADD COLUMN "refundedAt" TIMESTAMP(3),
  ADD COLUMN "refundRequestId" TEXT,
  ADD COLUMN "refundAttemptedAt" TIMESTAMP(3);

UPDATE "PaymentTransaction"
SET "surplusReason" = CASE WHEN "rawResponse"->>'duplicatePayment' = 'true' THEN 'DUPLICATE' ELSE 'UNAPPLIED' END::"SurplusReason"
WHERE "status" = 'SUCCESS'
  AND ("rawResponse"->>'duplicatePayment' = 'true' OR "rawResponse"->>'unappliedPayment' = 'true');

CREATE UNIQUE INDEX "PaymentTransaction_refundRequestId_key" ON "PaymentTransaction"("refundRequestId");
CREATE INDEX "PaymentTransaction_surplusReason_refundedAt_idx" ON "PaymentTransaction"("surplusReason", "refundedAt");
