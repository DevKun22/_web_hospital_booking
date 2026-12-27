import { Prisma } from "../../../generated/prisma/client.js";
import { databaseSchema, prisma } from "../../config/prisma.js";
import { logger } from "../../observability/logger.js";
import { parseSearchText } from "./search.query.js";
import type { PublicSearchQuery, PublicSearchResult, SearchDocumentType } from "./search.types.js";
import { SEARCH_DOCUMENT_TYPES } from "./search.types.js";
import { resolveSupportSearchUrl } from "./search.urls.js";

// Tìm kiếm công khai bằng full-text của Postgres trên view vật chất "SearchDocument" (xem migration search_document_view):
// chỉ mục GIN cho tsvector (khớp từ, tiền tố, xếp hạng theo trọng số) và chỉ mục trigram cho lỗi gõ sai.
// Khác bản chỉ mục trong bộ nhớ: không tốn RAM của API, không treo luồng chính, mọi instance thấy cùng kết quả.
const searchDocumentTable = Prisma.raw(`"${databaseSchema}"."SearchDocument"`);

const REFRESH_DEBOUNCE_MS = 2_000;
const MIN_FUZZY_LENGTH = 3;
// Khớp gần đúng chỉ dành cho truy vấn ngắn (lỗi gõ sai thường gặp ở đó); câu dài mà không khớp từ nào thì trigram chỉ trả
// về nhiễu nên trả rỗng.
const MAX_FUZZY_TOKENS = 3;

// Khi tìm mọi loại, mỗi loại luôn giữ được chừng này mục đầu.
const ROWS_PER_TYPE = 4;

const normalizeLimit = (limit?: number) => Math.min(Math.max(limit || 12, 1), 30);

const normalizeQuery = (value?: string) => (value || "").replace(/\s+/g, " ").trim().slice(0, 120);

const normalizeType = (type?: string): SearchDocumentType | "all" =>
  SEARCH_DOCUMENT_TYPES.includes(type as SearchDocumentType) ? (type as SearchDocumentType) : "all";

// `source` giữ giá trị "postgres" để không đổi hợp đồng API.
type SearchResponse = {
  items: PublicSearchResult[];
  /** Tổng số mục khớp của từng loại, kể cả phần chưa trả về. */
  totals: Partial<Record<SearchDocumentType, number>>;
  /** Không mục nào chứa đủ mọi từ, đây là các mục khớp nhiều từ nhất. */
  near: boolean;
  source: "empty" | "postgres";
};

const EMPTY: SearchResponse = { items: [], totals: {}, near: false, source: "empty" };

type SearchRow = {
  type: SearchDocumentType;
  id: string;
  title: string;
  description: string | null;
  slug: string | null;
  category: string | null;
  image: string | null;
  departmentName: string | null;
  price: number | null;
  score: number | string;
  total: number | bigint;
};

const toResult = (row: SearchRow): PublicSearchResult => {
  const base = {
    id: row.id,
    type: row.type,
    title: row.title,
    description: row.description,
    score: Number(row.score),
    source: "postgres" as const,
  };

  switch (row.type) {
    case "department":
      return { ...base, url: row.slug ? `/chuyen-khoa/${row.slug}` : "/chuyen-khoa", image: row.image };
    case "doctor":
      return {
        ...base,
        url: `/bac-si/${row.slug}`,
        image: row.image,
        departmentName: row.departmentName,
        price: row.price,
      };
    case "package":
      return {
        ...base,
        url: row.slug ? `/goi-kham/${row.slug}` : "/goi-kham",
        departmentName: row.departmentName,
        price: row.price,
      };
    case "article":
      return { ...base, url: `/kien-thuc/${row.slug}`, image: row.image };
    default:
      return {
        ...base,
        url: row.category
          ? `/hoi-dap?category=${encodeURIComponent(row.category)}`
          : resolveSupportSearchUrl({ title: row.title, description: row.description, fallback: "/hoi-dap" }),
      };
  }
};

class PublicSearchService {
  private refreshing: Promise<void> | null = null;
  private refreshedOnce = false;
  private dirty = false;
  private debounce: NodeJS.Timeout | null = null;

  // Làm mới view vật chất không khóa đọc (CONCURRENTLY). Nhiều lời gọi cùng lúc dùng chung một lần chạy; nếu có thay đổi
  // đến trong lúc đang chạy thì chạy thêm một lần nữa ngay sau đó.
  async refresh(): Promise<void> {
    if (this.refreshing) {
      this.dirty = true;
      return this.refreshing;
    }

    this.dirty = false;
    this.refreshing = prisma
      .$executeRaw(Prisma.sql`REFRESH MATERIALIZED VIEW CONCURRENTLY ${searchDocumentTable}`)
      .then(() => {
        this.refreshedOnce = true;
      })
      .finally(() => {
        this.refreshing = null;
      });

    await this.refreshing;
    if (this.dirty) await this.refresh();
  }

  // Quản trị sửa nội dung công khai: làm mới ở nền sau một khoảng ngắn (gộp nhiều thao tác sửa liên tiếp).
  invalidateIndex() {
    if (this.debounce) clearTimeout(this.debounce);
    this.debounce = setTimeout(() => {
      this.debounce = null;
      this.refresh().catch((error) => logger.error("[SEARCH_INDEX] refresh failed:", error));
    }, REFRESH_DEBOUNCE_MS);
    this.debounce.unref?.();
  }

  async search(query: PublicSearchQuery): Promise<SearchResponse> {
    const q = normalizeQuery(query.q);
    if (q.length < 2) return EMPTY;

    const text = parseSearchText(q);
    const { tokens, phrase, gender } = text;
    if (tokens.length === 0 && !gender) return EMPTY;

    // View được dựng lúc migration; sau khi khởi động (hoặc sau khi nạp dữ liệu mẫu) làm mới một lần để khỏi trả dữ liệu cũ.
    if (!this.refreshedOnce) {
      await this.refresh().catch((error) => logger.error("[SEARCH_INDEX] initial refresh failed:", error));
    }

    const type = normalizeType(query.type);
    const limit = normalizeLimit(query.limit);
    const filter = Prisma.sql`
      ${type === "all" ? Prisma.empty : Prisma.sql`AND "type" = ${type}`}
      ${gender ? Prisma.sql`AND "type" = 'doctor'` : Prisma.empty}`;
    const find = (match: Prisma.Sql, hits = Prisma.sql`1`, minimum = 1) =>
      prisma.$queryRaw<SearchRow[]>(Prisma.sql`
        WITH found AS (
          SELECT *, ${hits} AS "hits", ${this.score(text)} AS "score"
          FROM ${searchDocumentTable}
          WHERE ${match} ${filter}
        ), ranked AS (
          SELECT *,
            COUNT(*) OVER (PARTITION BY "type") AS "total",
            ROW_NUMBER() OVER (PARTITION BY "type" ORDER BY "score" DESC, "title" ASC) AS "place"
          FROM found
          WHERE "hits" >= ${minimum} AND "hits" = (SELECT MAX("hits") FROM found)
        )
        SELECT "type", "id", "title", "description", "slug", "category", "image", "departmentName", "price", "score", "total"
        FROM ranked
        -- Loại có nhiều mục không được đẩy hết các loại khác ra ngoài giới hạn.
        ORDER BY ("place" <= ${ROWS_PER_TYPE}) DESC, "score" DESC, "title" ASC
        LIMIT ${limit}
      `);
    const matches = (tsQuery: string) => Prisma.sql`"searchVector" @@ to_tsquery('simple', ${tsQuery})`;
    const respond = (rows: SearchRow[], near = false): SearchResponse => ({
      items: rows.map(toResult).sort((left, right) => right.score! - left.score!),
      totals: Object.fromEntries(rows.map((row) => [row.type, Number(row.total)])),
      near: near && rows.length > 0,
      source: "postgres",
    });

    // Tìm lần lượt từ chặt tới rộng, dừng ở bước đầu tiên có kết quả.
    if (gender) {
      // "Bác sĩ nam" có thể là người tên Nam. Ngoài ra hệ thống không lưu giới tính bác sĩ và không đoán theo tên:
      // đưa danh sách bác sĩ khớp phần còn lại của câu và báo là chưa khớp đủ.
      const named = await find(Prisma.sql`"titleFolded" ~ ${`\\m${text.genderWord}\\M`} ${tokens.length ? Prisma.sql`AND ${matches(text.tsQuery)}` : Prisma.empty}`);
      if (named.length) return respond(named);
      return respond(await find(tokens.length ? matches(text.tsQuery) : Prisma.sql`TRUE`), true);
    }
    if (text.wholeQuery) {
      const whole = await find(matches(text.wholeQuery));
      if (whole.length) return respond(whole);
    }
    const typing = await find(matches(text.tsQuery));
    if (typing.length) return respond(typing);

    // Khớp gần đúng theo trigram trên tiêu đề (bắt lỗi gõ sai như "tim mahc").
    if (phrase.length >= MIN_FUZZY_LENGTH && tokens.length <= MAX_FUZZY_TOKENS) {
      const fuzzy = await prisma.$queryRaw<SearchRow[]>(Prisma.sql`
        SELECT "type", "id", "title", "description", "slug", "category", "image", "departmentName", "price",
          similarity("titleFolded", ${phrase}) AS "score",
          COUNT(*) OVER (PARTITION BY "type") AS "total"
        FROM ${searchDocumentTable}
        WHERE "titleFolded" % ${phrase} ${filter}
        ORDER BY "score" DESC, "title" ASC
        LIMIT ${limit}
      `);
      if (fuzzy.length) return respond(fuzzy);
    }

    // "Huyết áp cao", "khám mắt cho bé": không mục nào chứa đủ, lấy mục chứa nhiều từ nhất và báo cho giao diện biết.
    if (text.nearTokens.length === 0) return respond([]);
    const hits = Prisma.join(text.nearTokens.map((token) => Prisma.sql`(${matches(token)})::int`), " + ");
    return respond(await find(matches(text.nearTokens.join(" | ")), hits, text.nearMinimum), true);
  }

  private score({ phrase, tokens, forDoctor }: ReturnType<typeof parseSearchText>) {
    const words = tokens.length ? tokens.join(" & ") : phrase;
    return Prisma.sql`(
      CASE "type"
        WHEN 'department' THEN CASE WHEN strpos("titleFolded", ${phrase}) > 0 THEN 30 ELSE 15 END
        WHEN 'doctor' THEN CASE WHEN strpos("titleFolded", ${phrase}) > 0 THEN 28 ELSE 14 END
        WHEN 'package' THEN CASE WHEN strpos("titleFolded", ${phrase}) > 0 THEN 24 ELSE 12 END
        WHEN 'faq' THEN CASE WHEN strpos("titleFolded", ${phrase}) > 0 THEN 20 ELSE 10 END
        ELSE CASE WHEN strpos("titleFolded", ${phrase}) > 0 THEN 16 ELSE 8 END
      END
      + CASE WHEN ${forDoctor} AND "type" = 'doctor' THEN 40 ELSE 0 END
      -- Mọi từ đều nằm nguyên vẹn trong tiêu đề (đúng tên) thì đứng trên mục chỉ nhắc tới từ đó trong phần mô tả.
      + CASE WHEN to_tsvector('simple', regexp_replace("titleFolded", '[^a-z0-9]+', ' ', 'g')) @@ to_tsquery('simple', ${words}) THEN 8 ELSE 0 END
      + "bonus"
      + CASE WHEN "titleFolded" LIKE ${phrase + "%"} THEN 3 ELSE 0 END
      + ts_rank("searchVector", to_tsquery('simple', ${words.replaceAll("&", "|")}))
    )`;
  }
}

export default new PublicSearchService();
