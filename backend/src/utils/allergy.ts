// Ô dị ứng là chữ tự do: nhiều người ghi "Không" để nói là không có. Chỉ khai báo có thật mới được cảnh báo, nếu không
// cảnh báo hiện ở mọi đơn và cảnh báo thật bị bỏ qua. Câu lạ hoặc nói thêm ("Không rõ", "Không ăn được tôm") giữ nguyên.
const NONE = /^(không|khong|ko|không có|khong co|chưa có|chưa ghi nhận|không ghi nhận|không dị ứng|không có dị ứng|không bị dị ứng|none|no|-+)[.\s]*$/iu;

export const declaredAllergies = (value?: string | null) => {
  const text = value?.normalize("NFC").trim();
  return text && !NONE.test(text) ? text : null;
};
