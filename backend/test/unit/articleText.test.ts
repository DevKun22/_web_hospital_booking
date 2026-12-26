import assert from "node:assert/strict";
import test from "node:test";
import { articleTextForKun } from "../../src/utils/articleText.js";

test("Kun đọc bảng thành từng câu có tên cột, bỏ màu, tô nền, gạch chân và ký hiệu bảo vệ", () => {
  const content = [
    "## <c-do>Sáng</c-do> hay tối",
    "Tập <n-vang>quá sức</n-vang> <u>dễ chấn thương</u>, theo Q&amp;A \\[1\\].",
    "---",
    "| Tiêu chí | Buổi sáng | Buổi tối |",
    "| --- | --- | --- |",
    "| Nhiệt độ | <c-xanh>Lạnh</c-xanh><br>dễ co cơ | Ấm hơn |",
    "| A\\|B |  | Có |",
    "|  |  |  |",
    "Kết bài.",
  ].join("\n");
  assert.deepEqual(articleTextForKun(content).split("\n").map((line) => line.trim()), [
    "## Sáng hay tối",
    "Tập quá sức dễ chấn thương, theo Q&A [1].",
    "- Nhiệt độ - Buổi sáng: Lạnh, dễ co cơ; Buổi tối: Ấm hơn",
    "- A|B - Buổi tối: Có",
    "Kết bài.",
  ]);
});

test("neo mục có màu trùng với neo ở trang web", async () => {
  const { splitArticleSections } = await import("../../src/services/chatbot/rag/chunker.js");
  const [section] = splitArticleSections("## <c-do>Ăn uống</c-do> &amp; <n-vang>vận động</n-vang>\nNội dung.");
  assert.equal(section.anchor, "an-uong-van-dong");
  assert.equal(section.body, "Nội dung.");
});
