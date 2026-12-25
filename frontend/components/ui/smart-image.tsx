/* eslint-disable @next/next/no-img-element */
import type { ComponentProps } from "react";
import { imageSrcSet, resizedImageUrl } from "@/lib/image-sizes";

type SmartImageProps = Omit<ComponentProps<"img">, "src" | "srcSet"> & {
  /** `undefined` khi ảnh nằm trong bộ nhớ trình duyệt và nơi gọi tự gắn địa chỉ qua `ref`. */
  src: string | undefined;
  /** Các bề rộng cần có (px). Có thì tự dựng `srcset` và dùng bề rộng giữa làm `src`; `sizes` mô tả bề rộng hiển thị. */
  widths?: readonly number[];
};

// Thẻ ảnh duy nhất của giao diện. Ảnh người dùng tải lên và ảnh mẫu nằm trên Cloudinary/Unsplash đã có bản theo kích thước (xem `lib/image-sizes`),
// nên không đi qua trình tối ưu ảnh của Next; luật `no-img-element` chỉ được tắt ở đây, không rải ở từng trang.
export function SmartImage({ src, widths, loading, decoding, alt = "", ...rest }: SmartImageProps) {
  const middle = widths ? widths[Math.floor((widths.length - 1) / 2)] : undefined;
  return (
    <img
      src={src && middle ? resizedImageUrl(src, middle) : src}
      srcSet={src && widths ? imageSrcSet(src, widths) : undefined}
      alt={alt}
      loading={loading ?? (rest.fetchPriority === "high" ? undefined : "lazy")}
      decoding={decoding ?? "async"}
      {...rest}
    />
  );
}
