-- Banner chỉ còn một vị trí ở trang chủ và một ảnh dùng chung cho web, app; mã nguồn không còn đọc ba cột này.
-- Banner từng đặt ở vị trí khác thì tắt trước, để không tự hiện ra trang chủ.
UPDATE "Banner" SET "isActive" = false WHERE "position"::text <> 'HOME_HERO';

-- Ảnh bản điện thoại cũ vẫn nằm trong thư viện, chỉ không còn ghi là đang dùng cho banner.
UPDATE "MediaAsset" m
SET "isUsed" = false, "ownerType" = NULL, "ownerId" = NULL, "updatedAt" = CURRENT_TIMESTAMP
WHERE m."ownerType"::text = 'BANNER'
  AND NOT EXISTS (SELECT 1 FROM "Banner" b WHERE b.id = m."ownerId" AND b."image" = m."url");

DROP INDEX IF EXISTS "Banner_position_isActive_idx";
ALTER TABLE "Banner"
  DROP COLUMN "mobileImage",
  DROP COLUMN "target",
  DROP COLUMN "position";
