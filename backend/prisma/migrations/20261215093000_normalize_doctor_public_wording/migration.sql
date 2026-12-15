-- Đồng bộ hai câu mẫu với nội dung seed hiện hành.
UPDATE "DoctorProfile"
SET
  "bio" = replace("bio", 'để người bệnh yên tâm tái khám.', 'để mỗi lần tái khám được an tâm hơn.'),
  "motto" = CASE
    WHEN "motto" = 'Lắng nghe người bệnh là bước đầu của điều trị.'
      THEN 'Lắng nghe là bước đầu của điều trị.'
    ELSE "motto"
  END,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "bio" LIKE '%để người bệnh yên tâm tái khám.%'
   OR "motto" = 'Lắng nghe người bệnh là bước đầu của điều trị.';
