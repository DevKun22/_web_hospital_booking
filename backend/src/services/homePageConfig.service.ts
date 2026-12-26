import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";

const HOME_PAGE_CONFIG_KEY = "public_home_config";

type HomePageSectionConfig = {
  enabled: boolean;
  eyebrow: string;
  title: string;
  description: string;
  limit: number;
};

/** Số mục mỗi lần hiện của danh sách bác sĩ, gói khám, chuyên khoa trên web và app. */
export const LIST_PAGE_SIZE = { min: 4, max: 20, default: 8 };

type HomePageConfigValue = {
  listPageSize: number;
  announcement: {
    enabled: boolean;
    label: string;
    message: string;
    ctaLabel: string;
    ctaHref: string;
    startAt: string | null;
    endAt: string | null;
  };
  sections: {
    serviceHub: { enabled: boolean };
    departments: HomePageSectionConfig;
    doctors: HomePageSectionConfig;
    packages: HomePageSectionConfig;
    articles: HomePageSectionConfig;
    partners: HomePageSectionConfig;
  };
};

const defaultHomePageConfig: HomePageConfigValue = {
  listPageSize: LIST_PAGE_SIZE.default,
  announcement: {
    enabled: true,
    label: "Chương trình sức khỏe",
    message:
      "Chủ động chọn bác sĩ, ngày khám và gói chăm sóc phù hợp cho bạn và gia đình.",
    ctaLabel: "Xem chương trình",
    ctaHref: "/goi-kham",
    startAt: null,
    endAt: null,
  },
  sections: {
    serviceHub: { enabled: true },
    departments: {
      enabled: true,
      eyebrow: "Chuyên khoa",
      title: "Chuyên khoa",
      description: "Chọn theo dấu hiệu Quý khách đang gặp.",
      limit: 4,
    },
    doctors: {
      enabled: true,
      eyebrow: "Bác sĩ",
      title: "Bác sĩ đang nhận lịch",
      description: "Chọn một giờ để đặt ngay.",
      limit: 3,
    },
    packages: {
      enabled: true,
      eyebrow: "Gói khám",
      title: "Gói khám",
      description: "Chi phí và hạng mục hiển thị trước khi đặt.",
      limit: 3,
    },
    articles: {
      enabled: true,
      eyebrow: "Kiến thức",
      title: "Kiến thức sức khỏe",
      description: "Thông tin hữu ích để chủ động chăm sóc bản thân.",
      limit: 4,
    },
    partners: {
      enabled: true,
      eyebrow: "Mạng lưới đồng hành",
      title: "Kết nối hệ sinh thái chăm sóc sức khỏe",
      description: "Các đơn vị hợp tác đã được cơ sở khám xác thực và công bố.",
      limit: 12,
    },
  },
};

type HomePageConfigInput = {
  listPageSize?: number;
  announcement?: Partial<HomePageConfigValue["announcement"]>;
  sections?: {
    serviceHub?: Partial<HomePageConfigValue["sections"]["serviceHub"]>;
    departments?: Partial<HomePageSectionConfig>;
    doctors?: Partial<HomePageSectionConfig>;
    packages?: Partial<HomePageSectionConfig>;
    articles?: Partial<HomePageSectionConfig>;
    partners?: Partial<HomePageSectionConfig>;
  };
};

const toPrismaJson = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

const asRecord = (value: Prisma.JsonValue | null | undefined) =>
  value && !Array.isArray(value) && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};

const normalize = (
  value: Prisma.JsonValue | null | undefined,
): HomePageConfigValue => {
  const record = asRecord(value);
  const announcement = asRecord(record.announcement as Prisma.JsonValue);
  const sections = asRecord(record.sections as Prisma.JsonValue);

  return {
    listPageSize: typeof record.listPageSize === "number" ? record.listPageSize : LIST_PAGE_SIZE.default,
    announcement: {
      ...defaultHomePageConfig.announcement,
      ...announcement,
    } as HomePageConfigValue["announcement"],
    sections: {
      serviceHub: {
        ...defaultHomePageConfig.sections.serviceHub,
        ...asRecord(sections.serviceHub as Prisma.JsonValue),
      } as HomePageConfigValue["sections"]["serviceHub"],
      departments: {
        ...defaultHomePageConfig.sections.departments,
        ...asRecord(sections.departments as Prisma.JsonValue),
      } as HomePageSectionConfig,
      doctors: {
        ...defaultHomePageConfig.sections.doctors,
        ...asRecord(sections.doctors as Prisma.JsonValue),
      } as HomePageSectionConfig,
      packages: {
        ...defaultHomePageConfig.sections.packages,
        ...asRecord(sections.packages as Prisma.JsonValue),
      } as HomePageSectionConfig,
      articles: {
        ...defaultHomePageConfig.sections.articles,
        ...asRecord(sections.articles as Prisma.JsonValue),
      } as HomePageSectionConfig,
      partners: {
        ...defaultHomePageConfig.sections.partners,
        ...asRecord(sections.partners as Prisma.JsonValue),
      } as HomePageSectionConfig,
    },
  };
};

class HomePageConfigService {
  /** Danh sách công khai không nói rõ số mục thì dùng con số này, nên web và app luôn giống nhau. */
  async listPageSize() {
    const setting = await prisma.appSetting.findUnique({
      where: { scope_key: { scope: "SITE", key: HOME_PAGE_CONFIG_KEY } },
      select: { value: true },
    });
    return normalize(setting?.value).listPageSize;
  }

  async get() {
    const setting = await prisma.appSetting.upsert({
      where: { scope_key: { scope: "SITE", key: HOME_PAGE_CONFIG_KEY } },
      update: {},
      create: {
        scope: "SITE",
        key: HOME_PAGE_CONFIG_KEY,
        value: toPrismaJson(defaultHomePageConfig),
        description: "Public home page content and visibility settings",
      },
    });

    return { ...setting, value: normalize(setting.value) };
  }

  async update(input: HomePageConfigInput) {
    const current = await this.get();
    const nextValue = normalize({
      listPageSize: input.listPageSize ?? current.value.listPageSize,
      announcement: {
        ...current.value.announcement,
        ...input.announcement,
      },
      sections: {
        serviceHub: {
          ...current.value.sections.serviceHub,
          ...input.sections?.serviceHub,
        },
        departments: {
          ...current.value.sections.departments,
          ...input.sections?.departments,
        },
        doctors: {
          ...current.value.sections.doctors,
          ...input.sections?.doctors,
        },
        packages: {
          ...current.value.sections.packages,
          ...input.sections?.packages,
        },
        articles: {
          ...current.value.sections.articles,
          ...input.sections?.articles,
        },
        partners: {
          ...current.value.sections.partners,
          ...input.sections?.partners,
        },
      },
    } as unknown as Prisma.JsonValue);

    const setting = await prisma.appSetting.update({
      where: { scope_key: { scope: "SITE", key: HOME_PAGE_CONFIG_KEY } },
      data: { value: toPrismaJson(nextValue) },
    });

    return { ...setting, value: nextValue };
  }
}

export default new HomePageConfigService();
