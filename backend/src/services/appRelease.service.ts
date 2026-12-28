import { TtlCache } from "../utils/ttlCache.js";

// Bản app Android mới nhất, đọc từ GitHub Releases: đăng bản phát hành xong là app tự nhận ra, không phải nhập lại ở đâu.
const LATEST_URL = "https://api.github.com/repos/DevKun22/_web_hospital_booking/releases/latest";
const APK_NAME = "DevKunCare.apk";
const MAX_NOTES = 4;

export type AppRelease = { version: string; sizeBytes: number; downloadUrl: string; notes: string[] };
type GithubRelease = { tag_name?: string; body?: string | null; assets?: { name: string; size: number; browser_download_url: string }[] };

/** Các gạch đầu dòng dưới mục "Có gì mới" của ghi chú phát hành. */
const notesOf = (body: string) =>
  (body.split("**Có gì mới**")[1] ?? "")
    .split(/^\*\*/m)[0]
    .split(/\r?\n/)
    .flatMap((line) => /^\s*[-*]\s+(.+)$/.exec(line)?.[1] ?? [])
    .map((line) => line.replace(/[*`]/g, "").trim())
    .slice(0, MAX_NOTES);

/** Null khi bản phát hành không có số phiên bản hoặc chưa kèm tệp APK: chưa tải được thì không báo. */
export const readRelease = (release: GithubRelease): AppRelease | null => {
  const version = /^v?(\d+\.\d+\.\d+)$/.exec(release.tag_name ?? "")?.[1];
  const apk = release.assets?.find((asset) => asset.name === APK_NAME);
  if (!version || !apk) return null;
  return { version, sizeBytes: apk.size, downloadUrl: apk.browser_download_url, notes: notesOf(release.body ?? "") };
};

class AppReleaseService {
  // GitHub giới hạn số lần hỏi mỗi giờ nên lưu 10 phút, kể cả lúc hỏi không được.
  private readonly cache = new TtlCache<AppRelease | null>(1, 10 * 60_000);
  private lastKnown: AppRelease | null = null;

  latest(): Promise<AppRelease | null> {
    return this.cache.getOrLoad("latest", async () => {
      try {
        const response = await fetch(LATEST_URL, { signal: AbortSignal.timeout(5_000), headers: { accept: "application/vnd.github+json" } });
        if (response.ok) this.lastKnown = readRelease((await response.json()) as GithubRelease);
      } catch {
        // Không hỏi được thì dùng kết quả gần nhất; app coi null là chưa biết và không báo gì.
      }
      return this.lastKnown;
    });
  }
}

export default new AppReleaseService();
