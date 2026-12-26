import assert from "node:assert/strict";
import { test } from "node:test";
import { articleSpeechText } from "../article-speech";

test("đọc bài viết: có tiêu đề, mục, đoạn, danh sách; bỏ ảnh, bảng, ký hiệu và địa chỉ web", () => {
  const content = [
    "## Ngủ bao nhiêu",
    "Cần **7 đến 9 tiếng** mỗi đêm.",
    "![Phòng ngủ](https://res.cloudinary.com/demo/a.jpg)",
    "- Ngủ đúng giờ\n- Tránh [cà phê](https://vi-du.test/ca-phe)",
    "| Tuổi | Giờ |\n| --- | --- |\n| 18 | 8 |",
    "---",
    "Nguồn: https://vi-du.test/bai-goc",
  ].join("\n\n");
  assert.equal(articleSpeechText("Giấc ngủ", content), "Giấc ngủ\nNgủ bao nhiêu\nCần 7 đến 9 tiếng mỗi đêm.\nNgủ đúng giờ\nTránh cà phê\nNguồn:");
});
