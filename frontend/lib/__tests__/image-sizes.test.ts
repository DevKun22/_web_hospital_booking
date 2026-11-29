import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { imageSrcSet, resizedImageUrl } from "../image-sizes";

describe("resizedImageUrl", () => {
  it("Cloudinary: thêm phép biến đổi đúng bề rộng, giữ phiên bản và đường dẫn", () => {
    assert.equal(
      resizedImageUrl("https://res.cloudinary.com/demo/image/upload/v1700000000/hospital/a.jpg", 640),
      "https://res.cloudinary.com/demo/image/upload/c_limit,w_640,f_auto,q_auto/v1700000000/hospital/a.jpg",
    );
  });

  it("Cloudinary đã có phép biến đổi riêng thì giữ nguyên", () => {
    const url = "https://res.cloudinary.com/demo/image/upload/c_fill,w_300,h_300/v1/a.jpg";
    assert.equal(resizedImageUrl(url, 640), url);
  });

  it("Unsplash: đổi tham số w, giữ các tham số khác", () => {
    const resized = new URL(resizedImageUrl("https://images.unsplash.com/photo-1?auto=format&fit=crop&w=1600&q=80", 640));
    assert.equal(resized.searchParams.get("w"), "640");
    assert.equal(resized.searchParams.get("fit"), "crop");
    assert.equal(resized.searchParams.get("q"), "80");
  });

  it("nguồn khác, địa chỉ tương đối và giá trị trống giữ nguyên", () => {
    assert.equal(resizedImageUrl("https://example.com/a.jpg", 640), "https://example.com/a.jpg");
    assert.equal(resizedImageUrl("/logo.svg", 640), "/logo.svg");
    assert.equal(resizedImageUrl("", 640), "");
    assert.equal(resizedImageUrl(null, 640), "");
  });
});

describe("imageSrcSet", () => {
  it("tạo srcset theo các bề rộng", () => {
    const set = imageSrcSet("https://res.cloudinary.com/demo/image/upload/v1/a.jpg", [320, 640]);
    assert.equal(
      set,
      "https://res.cloudinary.com/demo/image/upload/c_limit,w_320,f_auto,q_auto/v1/a.jpg 320w, https://res.cloudinary.com/demo/image/upload/c_limit,w_640,f_auto,q_auto/v1/a.jpg 640w",
    );
  });

  it("nguồn không đổi được kích thước thì không có srcset", () => {
    assert.equal(imageSrcSet("https://example.com/a.jpg", [320, 640]), undefined);
    assert.equal(imageSrcSet(undefined, [320]), undefined);
  });
});
