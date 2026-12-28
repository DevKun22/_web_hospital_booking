import type { NameCatalog } from "./language/name-reader.js";
import { packageCost } from "../../utils/packageCost.js";
import { TtlCache } from "../../utils/ttlCache.js";
import { prisma } from "../../config/prisma.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import { getVietnamNowParts, parseDateOnly } from "../../utils/time.js";
import { minutesOf, slotCardsOf } from "./flows/slot-cards.js";
import type { ChatBookingDraft, ChatbotRating, ChatbotResultGroup, ChatIntent } from "./chatbot.types.js";
import type { NLUCatalog } from "./ai/nlu.service.js";
import { getRuntimeConfig } from "../../config/runtimeConfig.js";
import BookingWindowService from "../bookingWindow.service.js";

export type ChatbotContext = {
  departments: {
    id: string;
    name: string;
    slug: string | null;
    description: string | null;
    symptomKeywords: string[];
    triageDescription: string | null;
    isTriageFallback: boolean;
    image?: string | null;
    doctorCount?: number;
    packageCount?: number;
    minFee?: number | null;
    rating?: ChatbotRating | null;
  }[];
  packages: {
    id: string;
    name: string;
    slug: string | null;
    departmentId: string | null;
    departmentName: string | null;
    summary: string | null;
    image?: string | null;
    itemCount?: number;
    resultTime?: string | null;
    supportsInsurance?: boolean;
    finalPrice: number;
  }[];
  doctors: {
    id: string;
    fullName: string;
    title: string | null;
    specialization: string | null;
    slug?: string | null;
    avatar?: string | null;
    experience?: number | null;
    expertise?: string[];
    rating?: ChatbotRating | null;
    departmentId: string;
    departmentName: string;
    consultationFee: number;
  }[];
  availableSlots: {
    id: string;
    doctorId: string;
    doctorName?: string;
    departmentId?: string;
    departmentName?: string;
    date: string;
    startTime: string;
    endTime: string;
  }[];
};

// Cột ngày lưu lúc 00:00 UTC (xem parseDateOnly), nên cắt chuỗi ISO là ra đúng ngày.
const toDateOnly = (date: Date) => date.toISOString().slice(0, 10);

const nluCatalogCache = new TtlCache<NLUCatalog>(1, 60_000);

const contextCacheTtlMs = getRuntimeConfig().chatbot.contextCacheTtlMs;

// Đệm danh mục cho trợ lý ảo; các yêu cầu cùng lúc với cùng khóa dùng chung một lần tải. TTL 0 là tắt đệm.
const contextCache = new TtlCache<unknown>(200, contextCacheTtlMs);

const loadCached = <T>(key: string, loader: () => Promise<T>) =>
  contextCacheTtlMs
    ? (contextCache.getOrLoad(key, loader) as Promise<T>)
    : loader();

const DOCTOR_OPEN = { isAvailable: true, user: { isActive: true } } satisfies Prisma.DoctorProfileWhereInput;
const ARTICLE_CARDS = 3;

type RatingRow = { doctorId: string; count: number; total: number };

/** Gộp điểm của một hay nhiều bác sĩ; chưa có đánh giá thì trả null để thẻ không hiện sao. */
export const ratingOf = (rows: RatingRow[], doctorIds: string[]): ChatbotRating | null => {
  const own = rows.filter((row) => doctorIds.includes(row.doctorId));
  const count = own.reduce((sum, row) => sum + row.count, 0);
  return count ? { average: Math.round((own.reduce((sum, row) => sum + row.total, 0) / count) * 10) / 10, count } : null;
};

class ChatbotContextService {
  /** Xóa bộ nhớ đệm danh mục (khoa, gói, bác sĩ, lịch trống) để lần sau đọc lại từ DB. */
  invalidate() {
    contextCache.clear();
    nluCatalogCache.clear();
  }

  loadNLUCatalog(): Promise<NLUCatalog> {
    return nluCatalogCache.getOrLoad("catalog", async () => {
      const [departments, packages, doctors] = await Promise.all([
        prisma.department.findMany({
          where: { isActive: true },
          select: { name: true },
          orderBy: { name: "asc" },
          take: 50,
        }),
        prisma.package.findMany({
          where: { isActive: true },
          select: { name: true },
          orderBy: { name: "asc" },
          take: 50,
        }),
        prisma.doctorProfile.findMany({
          where: { isAvailable: true, user: { isActive: true } },
          select: {
            title: true,
            user: { select: { fullName: true } },
          },
          orderBy: { user: { fullName: "asc" } },
          take: 50,
        }),
      ]);

      // AI receives only lightweight names for language resolution. IDs, prices
      // and slots stay server-side and are verified after extraction.
      const value: NLUCatalog = {
        departments: departments.map((item) => item.name),
        packages: packages.map((item) => item.name),
        doctors: doctors.map((item) =>
          [item.title, item.user.fullName].filter(Boolean).join(" "),
        ),
      };

      return value;
    });
  }

  async load(
    intent: ChatIntent,
    draft: ChatBookingDraft,
  ): Promise<ChatbotContext> {
    const shouldLoadPackages =
      [
        "SYMPTOM_TRIAGE",
        "DEPARTMENT_LIST",
        "DEPARTMENT_DETAIL",
        "PACKAGE_LIST",
        "PACKAGE_DETAIL",
        "BOOKING_START",
        "BOOKING_FORM_HELP",
      ].includes(intent) || Boolean(draft.departmentId || draft.packageId);
    const shouldLoadDoctors =
      [
        "DOCTOR_LIST",
        "AVAILABLE_SLOT_LOOKUP",
        "BOOKING_START",
        "BOOKING_FORM_HELP",
      ].includes(intent) || Boolean(draft.departmentId || draft.doctorId);
    const [departments, packages, doctors, availableSlots] =
      await Promise.all([
        this.getDepartments(),
        shouldLoadPackages ? this.getPackages(draft) : Promise.resolve([]),
        shouldLoadDoctors ? this.getDoctors(draft) : Promise.resolve([]),
        intent === "AVAILABLE_SLOT_LOOKUP" ||
        intent === "DOCTOR_LIST" ||
        draft.doctorId ||
        draft.departmentId
          ? this.getAvailableSlots(draft)
          : Promise.resolve([]),
      ]);

    return {
      departments,
      packages,
      doctors,
      availableSlots,
    };
  }

  /** Tên đang mở của khoa, bác sĩ, gói khám, để đối chiếu với tên người dùng gọi. */
  getNames(): Promise<NameCatalog> {
    return loadCached("names", async () => {
      const [department, packages, doctors] = await Promise.all([
        prisma.department.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" }, take: 200 }),
        prisma.package.findMany({ where: { isActive: true }, select: { id: true, name: true, departmentId: true }, orderBy: { name: "asc" }, take: 200 }),
        prisma.doctorProfile.findMany({ where: DOCTOR_OPEN, select: { id: true, departmentId: true, user: { select: { fullName: true } } }, orderBy: { user: { fullName: "asc" } }, take: 500 }),
      ]);
      return {
        department,
        package: packages.map((item) => ({ ...item, departmentId: item.departmentId ?? undefined })),
        doctor: doctors.map(({ user, ...item }) => ({ ...item, name: user.fullName })),
      };
    });
  }

  /** Điểm đánh giá theo bác sĩ, chỉ tính đánh giá đang hiển thị công khai (cùng điều kiện với trang bác sĩ). */
  private getRatings(): Promise<RatingRow[]> {
    return loadCached("ratings", async () =>
      (await prisma.review.groupBy({ by: ["doctorId"], where: { isVisible: true }, _count: { _all: true }, _sum: { rating: true } })).map((row) => ({
        doctorId: row.doctorId,
        count: row._count._all,
        total: row._sum.rating ?? 0,
      })),
    );
  }

  /** Vài bài kiến thức mới đăng nhất để hiện thành thẻ. */
  getLatestArticles(): Promise<ChatbotResultGroup[]> {
    return loadCached("articles", async () => {
      const where = { status: "PUBLISHED" } satisfies Prisma.ArticleWhereInput;
      const [articles, total] = await Promise.all([
        prisma.article.findMany({
          where,
          select: { id: true, title: true, slug: true, category: true, publishedAt: true, reviewerName: true, coverImage: true, department: { select: { name: true } } },
          orderBy: { publishedAt: "desc" },
          take: ARTICLE_CARDS,
        }),
        prisma.article.count({ where }),
      ]);
      if (!articles.length) return [];
      return [
        {
          type: "articles",
          title: "Bài viết mới nhất",
          items: articles.map((item) => ({
            type: "article" as const,
            id: item.id,
            name: item.title,
            slug: item.slug,
            category: item.category,
            publishedAt: item.publishedAt ? getVietnamNowParts(item.publishedAt).date : null,
            reviewerName: item.reviewerName,
            departmentName: item.department?.name ?? null,
            image: item.coverImage,
          })),
          total,
          limit: ARTICLE_CARDS,
        },
      ];
    });
  }

  async getDepartments() {
    const [departments, ratings] = await Promise.all([this.getDepartmentRows(), this.getRatings()]);
    return departments.map(({ doctors, _count, ...item }) => ({
      ...item,
      doctorCount: doctors.length,
      packageCount: _count.packages,
      minFee: doctors.length ? Math.min(...doctors.map((doctor) => doctor.consultationFee)) : null,
      rating: ratingOf(ratings, doctors.map((doctor) => doctor.id)),
    }));
  }

  private getDepartmentRows() {
    return loadCached("departments", () =>
      prisma.department.findMany({
        where: {
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          symptomKeywords: true,
          triageDescription: true,
          isTriageFallback: true,
          sections: true,
          image: true,
          doctors: { where: DOCTOR_OPEN, select: { id: true, consultationFee: true } },
          _count: { select: { packages: { where: { isActive: true } } } },
        },
        orderBy: {
          name: "asc",
        },
        take: 100,
      }),
    );
  }

  private async getPackages(draft: ChatBookingDraft) {
    const cacheKey = `packages:${draft.departmentId || "all"}`;
    const packages = await loadCached(cacheKey, () =>
      prisma.package.findMany({
        where: {
          isActive: true,
          departmentId: draft.departmentId,
        },
        select: {
          id: true,
          name: true,
          slug: true,
          departmentId: true,
          basePrice: true,
          serviceFee: true,
          summary: true,
          image: true,
          resultTime: true,
          isBHYTSupport: true,
          items: {
            select: {
              price: true,
              included: true,
            },
          },
          department: {
            select: {
              name: true,
            },
          },
        },
        orderBy: [{ isPopular: "desc" }, { basePrice: "asc" }],
        take: 100,
      }),
    );

    return packages.map((item) => ({
      id: item.id,
      name: item.name,
      slug: item.slug,
      departmentId: item.departmentId,
      departmentName: item.department?.name || null,
      summary: item.summary,
      image: item.image,
      itemCount: item.items.filter((packageItem) => packageItem.included).length,
      resultTime: item.resultTime,
      supportsInsurance: item.isBHYTSupport,
      finalPrice: packageCost(item).total,
    }));
  }

  private async getDoctors(draft: ChatBookingDraft) {
    const cacheKey = `doctors:${draft.departmentId || "all"}`;
    const ratings = await this.getRatings();
    const doctors = await loadCached(cacheKey, () =>
      prisma.doctorProfile.findMany({
        where: {
          isAvailable: true,
          departmentId: draft.departmentId,
          user: {
            isActive: true,
          },
          department: {
            isActive: true,
          },
        },
        select: {
          id: true,
          title: true,
          specialization: true,
          slug: true,
          experience: true,
          expertise: true,
          departmentId: true,
          consultationFee: true,
          user: {
            select: {
              avatar: true,
              fullName: true,
            },
          },
          department: {
            select: {
              name: true,
            },
          },
        },
        orderBy: {
          createdAt: "asc",
        },
        take: 100,
      }),
    );

    return doctors.map((doctor) => ({
      id: doctor.id,
      fullName: doctor.user.fullName,
      title: doctor.title,
      specialization: doctor.specialization,
      slug: doctor.slug,
      avatar: doctor.user.avatar,
      experience: doctor.experience,
      expertise: Array.isArray(doctor.expertise) ? doctor.expertise.filter((item): item is string => typeof item === "string") : [],
      rating: ratingOf(ratings, [doctor.id]),
      departmentId: doctor.departmentId,
      departmentName: doctor.department.name,
      consultationFee: doctor.consultationFee,
    }));
  }

  private async getAvailableSlots(draft: ChatBookingDraft): Promise<ChatbotContext["availableSlots"]> {
    const now = getVietnamNowParts();
    const today = now.date;
    const window = await BookingWindowService.current();
    const requestedDate = draft.date && draft.date >= today ? draft.date : undefined;
    // Lọc buổi, giờ và giờ đã qua NGAY TRONG TRUY VẤN rồi mới giới hạn số dòng: lọc sau `take` từng làm mất hết lịch buổi chiều
    // (20 khung đầu ngày toàn buổi sáng). Giờ lưu dạng chuỗi HH:mm đủ hai chữ số nên so sánh chuỗi đúng thứ tự thời gian.
    const periodFilter = draft.preferredTime ? {} : startTimeOfPeriod(draft.timePeriod);
    const notPast: Prisma.DoctorTimeSlotWhereInput = {
      OR: [{ date: { gt: window.earliestDate } }, { date: window.earliestDate, startTime: { gt: window.earliestTime } }],
    };
    const baseWhere: Prisma.DoctorTimeSlotWhereInput = {
      ...(draft.doctorId ? { doctorId: draft.doctorId } : {}),
      status: "AVAILABLE",
      appointment: { is: null },
      doctor: {
        ...(draft.departmentId ? { departmentId: draft.departmentId } : {}),
        isAvailable: true,
        user: { isActive: true },
      },
      ...(Object.keys(periodFilter).length ? { startTime: periodFilter } : {}),
      AND: [notPast, { date: { lte: window.lastDate } }],
    };

    const slotSelect = {
      id: true, doctorId: true, date: true, startTime: true, endTime: true,
      doctor: { select: { title: true, user: { select: { fullName: true } }, department: { select: { id: true, name: true } } } },
    } satisfies Prisma.DoctorTimeSlotSelect;
    const findSlots = (date: Date | { gte: Date }, take: number, anyPeriod = false) =>
      prisma.doctorTimeSlot.findMany({
        where: { ...baseWhere, ...(anyPeriod ? { startTime: undefined } : {}), date },
        select: slotSelect,
        orderBy: [{ date: "asc" }, { startTime: "asc" }],
        take,
      });

    // Hỏi đúng một giờ: lấy cả ngày đó rồi xếp theo độ gần với giờ muốn, giờ khớp đúng đứng đầu, kèm vài giờ gần nhất để chọn thay.
    const limit = draft.preferredTime ? 60 : SLOT_RESULT_LIMIT;
    let slots = requestedDate ? await findSlots(parseDateOnly(requestedDate), limit) : await findSlots({ gte: parseDateOnly(today) }, limit);
    // Ngày yêu cầu không còn lịch phù hợp: tìm từ ngày đó trở đi (luồng sẽ nói rõ là ngày khác).
    if (requestedDate && !slots.length) slots = await findSlots({ gte: parseDateOnly(requestedDate) }, limit);
    // Cả thời gian tới không có buổi đó (buổi tối): tìm giờ gần nhất ở buổi khác, luồng đặt lịch nói rõ là khác buổi.
    const otherPeriod = !slots.length && Object.keys(periodFilter).length > 0;
    if (otherPeriod) slots = await findSlots({ gte: parseDateOnly(requestedDate ?? today) }, limit, true);

    const toSlot = (slot: (typeof slots)[number]) => ({
      id: slot.id,
      doctorId: slot.doctorId,
      doctorName: slot.doctor ? [slot.doctor.title, slot.doctor.user.fullName].filter(Boolean).join(" ") : undefined,
      departmentId: slot.doctor?.department.id,
      departmentName: slot.doctor?.department.name,
      date: toDateOnly(slot.date),
      startTime: slot.startTime,
      endTime: slot.endTime,
    });
    let mapped = slots.map(toSlot);
    if (draft.preferredTime) {
      const wanted = minutesOf(draft.preferredTime);
      const firstDate = mapped[0]?.date;
      mapped = mapped
        .filter((slot) => slot.date === firstDate)
        .sort((a, b) => Math.abs(minutesOf(a.startTime) - wanted) - Math.abs(minutesOf(b.startTime) - wanted) || a.startTime.localeCompare(b.startTime))
        .slice(0, PREFERRED_TIME_ALTERNATIVES);
    }
    // Danh sách trên bị giới hạn số dòng: nạp đủ giờ trong ngày của các bác sĩ sẽ hiện, để số "còn thêm" trên thẻ là số thật.
    const cards = slotCardsOf(mapped, draft);
    if (!cards.length) return mapped;
    const rest = await prisma.doctorTimeSlot.findMany({
      where: {
        ...baseWhere,
        ...(otherPeriod ? { startTime: undefined } : {}),
        id: { notIn: mapped.map((slot) => slot.id) },
        OR: cards.map(([first]) => ({ doctorId: first.doctorId, date: parseDateOnly(first.date) })),
      },
      select: slotSelect,
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    });
    return [...mapped, ...rest.map(toSlot)];
  }
}

/** Số khung giờ nạp cho một lần trả lời (khung chat chỉ hiện vài khung đầu). */
const SLOT_RESULT_LIMIT = 20;
/** Hỏi một giờ cụ thể: trả giờ đó (nếu còn) và tối đa chừng này giờ gần nhất. */
const PREFERRED_TIME_ALTERNATIVES = 6;

/** Điều kiện giờ bắt đầu của từng buổi, áp ở truy vấn DB: sáng trước 12:00, chiều 12:00–17:59, tối từ 18:00. */
export const startTimeOfPeriod = (period: ChatBookingDraft["timePeriod"]): Prisma.StringFilter => {
  if (period === "MORNING") return { lt: "12:00" };
  if (period === "AFTERNOON") return { gte: "12:00", lt: "18:00" };
  if (period === "EVENING") return { gte: "18:00" };
  return {};
};

export default new ChatbotContextService();
