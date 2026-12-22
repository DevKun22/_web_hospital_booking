-- Thuốc đã thu ở hóa đơn bổ sung mà không được cấp cũng phải hoàn được, giống dòng trên hóa đơn chính.
ALTER TABLE "InvoiceSupplementItem" ADD COLUMN "refundedAt" TIMESTAMP(3);
ALTER TABLE "InvoiceSupplementItem" ADD COLUMN "refundReference" TEXT;
