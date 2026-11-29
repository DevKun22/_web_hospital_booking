// Địa chỉ ảnh theo bề rộng thật cần hiển thị. Ảnh tải lên Cloudinary bị giới hạn 1600 px và ảnh mẫu Unsplash lưu với `w=1600`, nên một thẻ
// rộng 343 px trên điện thoại vẫn kéo bản gấp khoảng 4,7 lần. Hàm này chỉ đổi địa chỉ của hai nguồn đã biết; nguồn khác giữ nguyên.

const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;
const HAS_TRANSFORMATION = /^(?!v\d+\/)[a-z]{1,3}_[^/]*\//i;

export function resizedImageUrl(url: string | null | undefined, width: number): string {
  if (!url) return "";
  const cloudinary = url.match(CLOUDINARY_UPLOAD);
  if (cloudinary) {
    // Đã có phép biến đổi riêng (không bắt đầu bằng phiên bản v123/) thì tôn trọng, không chồng thêm.
    if (HAS_TRANSFORMATION.test(cloudinary[2])) return url;
    return `${cloudinary[1]}c_limit,w_${width},f_auto,q_auto/${cloudinary[2]}`;
  }
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "images.unsplash.com") {
      parsed.searchParams.set("w", String(width));
      if (!parsed.searchParams.has("q")) parsed.searchParams.set("q", "75");
      return parsed.toString();
    }
  } catch {
    // Địa chỉ tương đối hoặc không hợp lệ: giữ nguyên.
  }
  return url;
}

/** `srcset` theo các bề rộng; undefined khi địa chỉ không thuộc nguồn có thể đổi kích thước (để trình duyệt dùng `src` thường). */
export function imageSrcSet(url: string | null | undefined, widths: readonly number[]): string | undefined {
  if (!url) return undefined;
  const sources = widths.map((width) => [resizedImageUrl(url, width), width] as const);
  if (sources.every(([resized]) => resized === url)) return undefined;
  return sources.map(([resized, width]) => `${resized} ${width}w`).join(", ");
}
