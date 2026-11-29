import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

type ApiEnvelope<T> = {
  success: boolean;
  data?: T;
};

type PublicDepartment = {
  slug: string | null;
  updatedAt?: string;
};

type PublicDoctor = {
  id: string;
  slug?: string;
  updatedAt?: string;
};

type PublicArticleList = {
  items: { slug: string; updatedAt?: string }[];
};

type PublicPackage = {
  slug: string | null;
  id: string;
  updatedAt?: string;
};

const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");

const parseLastModified = (value?: string) => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

const route = (
  path: string,
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"],
  priority: number,
  lastModified?: string,
): MetadataRoute.Sitemap[number] => ({
  url: `${SITE_URL}${path}`,
  changeFrequency,
  priority,
  lastModified: parseLastModified(lastModified),
});

async function fetchPublicData<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${apiBaseUrl}${path}`, {
      next: { revalidate: 3600 },
    });

    if (!response.ok) return null;

    const payload = (await response.json()) as ApiEnvelope<T>;
    return payload.data || null;
  } catch {
    return null;
  }
}

// Dựng lại mỗi giờ. Khi lúc đó API không trả lời (gói miễn phí hay ngủ), ném lỗi để Next giữ bản sitemap tốt gần nhất thay vì
// lưu một bản thiếu toàn bộ URL động trong cả giờ. Lúc build thì không ném để không làm hỏng việc triển khai.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [articles, departments, doctors, packages] = await Promise.all([
    fetchPublicData<PublicArticleList>("/articles?limit=30"),
    fetchPublicData<PublicDepartment[]>("/departments"),
    fetchPublicData<PublicDoctor[]>("/doctors?seo=slug-v1"),
    fetchPublicData<PublicPackage[]>("/packages"),
  ]);

  const incomplete = !articles || !departments || !doctors || !packages;
  if (incomplete && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error("Không tải đủ dữ liệu để dựng sitemap");
  }

  const staticRoutes: MetadataRoute.Sitemap = [
    route("/", "daily", 1),
    route("/dat-lich", "daily", 0.95),
    route("/chuyen-khoa", "weekly", 0.85),
    route("/bac-si", "weekly", 0.85),
    route("/goi-kham", "weekly", 0.85),
    route("/kien-thuc", "weekly", 0.8),
    route("/ho-tro", "weekly", 0.8),
    route("/hoi-dap", "weekly", 0.7),
    route("/huong-dan/dat-lich", "monthly", 0.7),
  ];

  const departmentRoutes =
    departments
      ?.filter((item) => item.slug)
      .map((item) => route(`/chuyen-khoa/${encodeURIComponent(item.slug!)}`, "weekly", 0.75, item.updatedAt)) || [];

  const doctorRoutes = doctors?.map((item) => route(`/bac-si/${encodeURIComponent(item.slug || item.id)}`, "weekly", 0.65, item.updatedAt)) || [];

  const packageRoutes =
    packages?.map((item) => route(`/goi-kham/${encodeURIComponent(item.slug || item.id)}`, "weekly", 0.75, item.updatedAt)) || [];

  const articleRoutes = articles?.items.map((item) => route(`/kien-thuc/${encodeURIComponent(item.slug)}`, "monthly", 0.65, item.updatedAt)) || [];

  return [
    ...staticRoutes,
    ...departmentRoutes,
    ...doctorRoutes,
    ...packageRoutes,
    ...articleRoutes,
  ];
}
