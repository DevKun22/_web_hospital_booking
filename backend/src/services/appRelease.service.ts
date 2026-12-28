import { logger } from "../observability/logger.js";
import { TtlCache } from "../utils/ttlCache.js";

// Bản app Android mới nhất, đọc từ GitHub Releases: đăng bản phát hành xong là app tự nhận ra, không phải nhập lại ở đâu.
// Đọc link tải và danh sách phát hành công khai, không dùng API của GitHub: API giới hạn 60 lần mỗi giờ theo địa chỉ mạng,
// mà máy chủ thuê dùng chung địa chỉ với nhiều hệ thống khác nên thường hết lượt.
const RELEASES_URL = "https://github.com/DevKun22/_web_hospital_booking/releases";
const LATEST_APK_URL = `${RELEASES_URL}/latest/download/DevKunCare.apk`;
const MAX_NOTES = 4;

export type AppRelease = { version: string; sizeBytes: number; downloadUrl: string; notes: string[] };

const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&amp;": "&" };
const unescapeHtml = (value: string) => value.replace(/&(?:lt|gt|quot|#39|amp);/g, (entity) => ENTITIES[entity]);

/** Các gạch đầu dòng dưới mục "Có gì mới" của đúng phiên bản trong danh sách phát hành. */
export const readNotes = (feed: string, version: string): string[] => {
  const entry = feed.split("<entry>").find((item) => item.includes(`/releases/tag/v${version}"`));
  const html = unescapeHtml(/<content[^>]*>([\s\S]*?)<\/content>/.exec(entry ?? "")?.[1] ?? "");
  const list = /Có gì mới<\/strong>[\s\S]*?<ul>([\s\S]*?)<\/ul>/.exec(html)?.[1] ?? "";
  return [...list.matchAll(/<li>([\s\S]*?)<\/li>/g)]
    .map((item) => unescapeHtml(item[1].replace(/<[^>]+>/g, "")).trim())
    .filter(Boolean)
    .slice(0, MAX_NOTES);
};

const ask = (url: string, init: RequestInit = {}) => fetch(url, { signal: AbortSignal.timeout(5_000), ...init });

const readLatest = async (): Promise<AppRelease> => {
  // Link "latest" chuyển tới tệp của bản mới nhất, địa chỉ đó có sẵn số phiên bản.
  const downloadUrl = (await ask(LATEST_APK_URL, { method: "HEAD", redirect: "manual" })).headers.get("location") ?? "";
  const version = /\/releases\/download\/v(\d+\.\d+\.\d+)\//.exec(downloadUrl)?.[1];
  if (!version) throw new Error("Link tải mới nhất không trỏ tới bản phát hành nào");
  // Dung lượng và ghi chú chỉ để hiện thêm: thiếu thì vẫn báo có bản mới.
  const [sizeBytes, notes] = await Promise.all([
    ask(downloadUrl, { method: "HEAD" }).then((response) => (response.ok ? Number(response.headers.get("content-length")) || 0 : 0), () => 0),
    ask(`${RELEASES_URL}.atom`).then(async (response) => (response.ok ? readNotes(await response.text(), version) : []), () => []),
  ]);
  return { version, sizeBytes, downloadUrl, notes };
};

class AppReleaseService {
  private readonly cache = new TtlCache<AppRelease | null>(1, 10 * 60_000);
  private lastKnown: AppRelease | null = null;

  /** Hỏi không được thì dùng kết quả gần nhất; null là chưa biết và app không báo gì. */
  latest(): Promise<AppRelease | null> {
    return this.cache.getOrLoad("latest", async () => {
      try {
        this.lastKnown = await readLatest();
      } catch (error) {
        logger.warn("[APP_RELEASE] cannot read latest release:", error);
      }
      return this.lastKnown;
    });
  }
}

export default new AppReleaseService();
