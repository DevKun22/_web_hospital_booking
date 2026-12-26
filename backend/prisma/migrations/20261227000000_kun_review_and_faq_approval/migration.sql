-- Lý do người dùng chê và kết quả xử lý của quản trị, để không phải xem lại một câu nhiều lần.
ALTER TABLE "ChatbotLog" ADD COLUMN "feedbackReason" TEXT;
ALTER TABLE "ChatbotLog" ADD COLUMN "resolution" TEXT;
ALTER TABLE "ChatbotLog" ADD COLUMN "resolvedAt" TIMESTAMP(3);
CREATE INDEX "ChatbotLog_resolvedAt_createdAt_idx" ON "ChatbotLog"("resolvedAt", "createdAt");

-- Câu hỏi đáp: bản chờ duyệt nằm riêng, bản đang dùng không đổi cho tới khi được duyệt. Câu đang có coi như đã duyệt.
ALTER TABLE "FAQ" ADD COLUMN "isMedical" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "FAQ" ADD COLUMN "approvedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "FAQ" ADD COLUMN "pending" JSONB;
