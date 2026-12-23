// Danh mục nguồn dữ liệu trong tài khoản mà Kun tra được (lịch hẹn có luồng riêng vì có thao tác hủy). Mỗi nguồn khai báo một chỗ:
// mô tả cho AI phân tích ý định và dấu hiệu dùng khi AI không chạy. Thêm nguồn mới thì thêm ở đây và một hàm đọc trong account.flow.
// Tệp này không đọc dữ liệu nên đưa vào lời nhắc AI được.

export const ACCOUNT_TOPICS = {
  INVOICE: {
    title: "Hóa đơn",
    description: "tiền của chính người hỏi: còn phải trả, đã trả chưa, tiền được hoàn, hóa đơn, viện phí",
    signal: /\b(hoa don|vien phi|con no|no (bao nhieu|tien)|phai tra|chua tra|chua thanh toan|thanh toan chua|da tra|tien (thuoc|kham)|duoc hoan|hoan (tien|lai))\b/,
  },
  PRESCRIPTION: {
    title: "Đơn thuốc",
    description: "đơn thuốc bác sĩ đã kê cho chính người hỏi, đã cấp hay chưa (không phải xin tư vấn uống thuốc gì)",
    signal: /\b(don thuoc|toa thuoc|thuoc bac si (ke|cho))\b/,
  },
  MEDICAL_RECORD: {
    title: "Kết quả khám",
    description: "phiếu khám, kết quả khám, xét nghiệm của chính người hỏi đã có chưa, xem ở đâu",
    signal: /\b(ket qua|phieu kham|ho so kham)\b/,
  },
  NOTIFICATION: {
    title: "Thông báo",
    description: "thông báo gửi cho tài khoản, có gì mới",
    signal: /\b(thong bao)\b/,
  },
  TODO: {
    title: "Việc cần làm",
    description: "tổng quan tài khoản: có việc gì cần làm, còn gì đang chờ, nhắc việc",
    signal: /\b(viec (gi )?(can|phai) lam|co viec gi|con gi (dang )?cho|tong quan tai khoan)\b/,
  },
} as const;

export type AccountTopic = keyof typeof ACCOUNT_TOPICS;

export const ACCOUNT_TOPIC_KEYS = Object.keys(ACCOUNT_TOPICS) as AccountTopic[];

export const accountTopicPrompt = () => ACCOUNT_TOPIC_KEYS.map((key) => `- ${key}: ${ACCOUNT_TOPICS[key].description}.`).join("\n");

// Đường lùi không có AI: phải vừa nhắc tới một nguồn dữ liệu vừa nói về chính mình, và không phải câu hỏi quy định chung.
const PERSONAL_CUE = /\b(toi|minh|em|cua toi)\b|\b(con no|chua tra|chua thanh toan|duoc hoan|co viec gi|viec can lam)\b/;
const GENERAL_QUESTION = /\b(bao lau|truoc may|quy dinh|chinh sach|the nao|duoc khong|cach nao|bang gi|gia bao nhieu|gom (nhung )?gi|truoc khi)\b/;

export const matchAccountTopics = (foldedMessage: string): AccountTopic[] =>
  PERSONAL_CUE.test(foldedMessage) && !GENERAL_QUESTION.test(foldedMessage)
    ? ACCOUNT_TOPIC_KEYS.filter((key) => ACCOUNT_TOPICS[key].signal.test(foldedMessage))
    : [];
