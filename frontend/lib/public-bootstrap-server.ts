import { serverApiRequest } from "@/lib/server-api";
import { defaultPublicPresentationPolicy, type PublicPresentationPolicy } from "@/lib/public-presentation-policy";
import {
  emptySnapshot,
  toPublicHomeData,
  type PublicBootstrap,
  type PublicBootstrapSnapshot,
  type PublicBootstrapView,
} from "@/lib/public-bootstrap";

export function loadPublicPresentationPolicy(): Promise<PublicPresentationPolicy> {
  return serverApiRequest<PublicPresentationPolicy>("/public/presentation-policy", {
    next: { revalidate: 15 },
    signal: AbortSignal.timeout(2500),
  }).catch(() => defaultPublicPresentationPolicy);
}

// Lấy dữ liệu công khai trên máy chủ. Lỗi không làm hỏng trang: trả về dữ liệu rỗng kèm thông báo,
// trình duyệt sẽ tự tải lại.
export async function loadPublicBootstrap(view: PublicBootstrapView, revalidate: number): Promise<PublicBootstrapSnapshot> {
  try {
    const bootstrap = await serverApiRequest<PublicBootstrap>("/public/bootstrap", {
      query: { view },
      next: { revalidate },
    });
    return { data: toPublicHomeData(bootstrap), fetchedAt: Date.now(), error: "" };
  } catch (error) {
    return emptySnapshot(error instanceof Error ? error.message : "Không tải được dữ liệu website");
  }
}
