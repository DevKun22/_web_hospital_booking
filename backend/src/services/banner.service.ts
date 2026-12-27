import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import MediaAssetService from "./mediaAsset.service.js";

/** Trang chủ web và app chiếu tối đa từng này banner. */
export const MAX_HOME_BANNERS = 5;

/** Nơi banner được mở tới, kèm chữ trên nút. Web, app và trang quản trị đều lấy từ đây nên nút luôn nói đúng nơi sẽ mở. */
export const BANNER_DESTINATIONS = [
  { path: "/dat-lich", label: "Đặt lịch", action: "Đặt lịch" },
  { path: "/goi-kham", label: "Gói khám", action: "Xem gói khám" },
  { path: "/bac-si", label: "Bác sĩ", action: "Xem bác sĩ" },
  { path: "/chuyen-khoa", label: "Chuyên khoa", action: "Xem chuyên khoa" },
  { path: "/kien-thuc", label: "Kiến thức", action: "Xem bài viết" },
] as const;

const actionOf = (linkUrl: string | null) =>
  BANNER_DESTINATIONS.find((item) => item.path === linkUrl)?.action ?? null;

type BannerInput = {
  title?: string;
  subtitle?: string | null;
  imageAssetId?: string;
  linkUrl?: string | null;
  isActive?: boolean;
  startAt?: string | null;
  endAt?: string | null;
};

const bannerSelect = {
  id: true,
  title: true,
  subtitle: true,
  image: true,
  linkUrl: true,
  isActive: true,
  startAt: true,
  endAt: true,
} satisfies Prisma.BannerSelect;

type BannerRow = Prisma.BannerGetPayload<{ select: typeof bannerSelect }>;

/** LIVE đang hiện, WAITING đủ điều kiện nhưng nằm ngoài số banner được chiếu, còn lại theo đúng tên. */
type BannerStatus = "LIVE" | "WAITING" | "SCHEDULED" | "EXPIRED" | "OFF";

const displayOrder = [{ order: "asc" }, { createdAt: "desc" }] satisfies Prisma.BannerOrderByWithRelationInput[];

// undefined: không đổi; null hoặc rỗng: bỏ giới hạn ngày.
const parseDate = (value?: string | null) =>
  value === undefined ? undefined : value ? new Date(value) : null;

const assertPeriod = (startAt?: Date | null, endAt?: Date | null) => {
  if (startAt && endAt && endAt <= startAt) {
    throw new AppError("Ngày kết thúc phải sau ngày bắt đầu", 400);
  }
};

const withStatus = (banners: BannerRow[], now = new Date()) => {
  let shown = 0;
  return banners.map((banner) => {
    let status: BannerStatus;
    if (!banner.isActive) status = "OFF";
    else if (banner.endAt && banner.endAt < now) status = "EXPIRED";
    else if (banner.startAt && banner.startAt > now) status = "SCHEDULED";
    else status = ++shown <= MAX_HOME_BANNERS ? "LIVE" : "WAITING";
    return { ...banner, status };
  });
};

class BannerService {
  async listPublic() {
    const banners = await prisma.banner.findMany({
      where: { isActive: true },
      select: bannerSelect,
      orderBy: displayOrder,
    });
    return withStatus(banners)
      .filter((banner) => banner.status === "LIVE")
      .map(({ id, title, subtitle, image, linkUrl }) => ({
        id,
        title,
        subtitle,
        image,
        linkUrl,
        linkLabel: actionOf(linkUrl),
      }));
  }

  async listDashboard() {
    const banners = await prisma.banner.findMany({ select: bannerSelect, orderBy: displayOrder });
    return { items: withStatus(banners), destinations: BANNER_DESTINATIONS, maxVisible: MAX_HOME_BANNERS };
  }

  private async getById(id: string) {
    const banner = await prisma.banner.findUnique({ where: { id }, select: bannerSelect });
    if (!banner) throw new AppError("Không tìm thấy banner", 404);
    return banner;
  }

  async create(input: Required<Pick<BannerInput, "title" | "imageAssetId">> & BannerInput) {
    const startAt = parseDate(input.startAt);
    const endAt = parseDate(input.endAt);
    assertPeriod(startAt, endAt);
    const imageAsset = await MediaAssetService.getUsableAsset(input.imageAssetId);

    return prisma.$transaction(async (tx) => {
      // Banner mới xếp cuối, không chen lên banner đang chiếu.
      const last = await tx.banner.aggregate({ _max: { order: true } });
      const banner = await tx.banner.create({
        data: {
          title: input.title,
          subtitle: input.subtitle,
          image: imageAsset.url,
          linkUrl: input.linkUrl,
          order: (last._max.order ?? 0) + 1,
          isActive: input.isActive,
          startAt,
          endAt,
        },
        select: bannerSelect,
      });
      await MediaAssetService.attachAsset(imageAsset.id, "BANNER", banner.id, tx);
      return banner;
    });
  }

  async update(id: string, input: BannerInput) {
    const current = await this.getById(id);
    const startAt = parseDate(input.startAt);
    const endAt = parseDate(input.endAt);
    if (startAt !== undefined || endAt !== undefined) {
      assertPeriod(
        startAt === undefined ? current.startAt : startAt,
        endAt === undefined ? current.endAt : endAt,
      );
    }

    return prisma.$transaction(async (tx) => {
      const imageAsset = input.imageAssetId
        ? await MediaAssetService.attachAsset(input.imageAssetId, "BANNER", id, tx)
        : null;
      const banner = await tx.banner.update({
        where: { id },
        data: {
          title: input.title,
          subtitle: input.subtitle,
          image: imageAsset?.url,
          linkUrl: input.linkUrl,
          isActive: input.isActive,
          startAt,
          endAt,
        },
        select: bannerSelect,
      });
      if (imageAsset && imageAsset.url !== current.image) {
        await MediaAssetService.detachOwnerAssetByUrl("BANNER", id, current.image, tx);
      }
      return banner;
    });
  }

  /** Lưu thứ tự của cả danh sách. Danh sách gửi lên phải khớp dữ liệu hiện có, để hai người sửa cùng lúc không đè nhau. */
  async reorder(ids: string[]) {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.banner.findMany({ select: { id: true } });
      const wanted = new Set(ids);
      if (wanted.size !== ids.length || existing.length !== ids.length || !existing.every((item) => wanted.has(item.id))) {
        throw new AppError("Danh sách banner vừa thay đổi, vui lòng tải lại", 409);
      }
      for (const [index, id] of ids.entries()) {
        await tx.banner.update({ where: { id }, data: { order: index + 1 } });
      }
    });
  }

  async delete(id: string) {
    const banner = await this.getById(id);
    await prisma.$transaction(async (tx) => {
      await MediaAssetService.detachOwnerAssets("BANNER", id, undefined, tx);
      await tx.banner.delete({ where: { id } });
    });
    return banner;
  }
}

export default new BannerService();
