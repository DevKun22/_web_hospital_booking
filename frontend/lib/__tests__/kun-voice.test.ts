import assert from "node:assert/strict";
import { test } from "node:test";
import { splitForReading } from "../../components/chatbot/kun-voice";

test("đọc câu trả lời theo từng câu, bỏ dấu đầu dòng, không cắt giữa số tiền", () => {
  assert.deepEqual(
    splitForReading("Quý khách có 1 khoản chờ trả: 516.000 đ. Trả tại quầy nhé!\n• Lịch sắp tới\n\n"),
    ["Quý khách có 1 khoản chờ trả: 516.000 đ.", "Trả tại quầy nhé!", "Lịch sắp tới"],
  );
});
