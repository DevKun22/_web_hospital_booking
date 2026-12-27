import PublicSearchService from "./search/search.service.js";
import { createFoldedMatcher } from "../utils/textSearch.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import { findArticleImages } from "../utils/articleImages.js";
import { createSlug } from "../utils/slug.js";
import KnowledgeService from "./chatbot/rag/knowledge.service.js";
import AuditLogService from "./auditLog.service.js";
import MediaAssetService from "./mediaAsset.service.js";
import { roleHasAnyPermission } from "./rbac.service.js";
import { runInBackground } from "../utils/backgroundWork.js";

// Bài viết kiến thức sức khỏe, đi qua ba giai đoạn:
//   chờ duyệt  → bác sĩ duyệt nội dung bằng tài khoản của mình (người duyệt không gõ tay, người viết không tự duyệt)
//   đã duyệt   → quản trị xuất bản
//   đã xuất bản → hiện ở /kien-thuc và là nguồn tri thức cho chatbot (đồng bộ ngay khi đổi)
// Sửa nội dung (tiêu đề, tóm tắt, nội dung) thì dấu duyệt bị xóa và bài về bản nháp: thứ người khám đọc luôn là bản đã được duyệt.

/** Bài quá ngắn không đủ làm tài liệu tham khảo. */
const MIN_PUBLISH_CONTENT = 300;

export type ArticleStage = "PENDING_REVIEW" | "READY" | "PUBLISHED";

type Actor = { userId: string; role: string };

type ArticleInput = {
  title?: string;
  slug?: string;
  summary?: string | null;
  content?: string;
  category?: string | null;
  departmentId?: string | null;
  /** Mã ảnh bìa đã tải lên kho ảnh; null khi cập nhật nghĩa là gỡ ảnh. */
  imageAssetId?: string | null;
};

const blankToNull = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const departmentSelect = { select: { id: true, name: true, slug: true } } as const;

/** Trang công khai không bao giờ thấy mã tài khoản nhân sự. */
const publicListSelect = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  category: true,
  coverImage: true,
  authorName: true,
  reviewerName: true,
  reviewedAt: true,
  status: true,
  publishedAt: true,
  updatedAt: true,
  department: departmentSelect,
} satisfies Prisma.ArticleSelect;

const publicDetailSelect = { ...publicListSelect, content: true, createdAt: true, departmentId: true } satisfies Prisma.ArticleSelect;

const dashboardListSelect = { ...publicListSelect, authorId: true, reviewedById: true } satisfies Prisma.ArticleSelect;

const dashboardDetailSelect = { ...dashboardListSelect, content: true, createdAt: true, departmentId: true } satisfies Prisma.ArticleSelect;

const stageWhere = (stage?: ArticleStage): Prisma.ArticleWhereInput => {
  if (stage === "PENDING_REVIEW") return { status: "DRAFT", reviewedAt: null };
  if (stage === "READY") return { status: "DRAFT", reviewedAt: { not: null } };
  if (stage === "PUBLISHED") return { status: "PUBLISHED" };
  return {};
};

class ArticleService {
  // ---- Công khai ----

  async listPublic(query: { category?: string; departmentId?: string; search?: string; skip: number; limit: number }) {
    // Tìm không phân biệt dấu, cùng cách với danh mục bác sĩ và gói khám.
    const matches = createFoldedMatcher(query.search);
    const matched = matches
      ? (await prisma.article.findMany({ where: { status: "PUBLISHED" }, select: { id: true, title: true, summary: true } })).filter((row) => matches([row.title, row.summary]))
      : null;
    const where: Prisma.ArticleWhereInput = {
      status: "PUBLISHED",
      ...(query.category ? { category: query.category } : {}),
      ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      ...(matched ? { id: { in: matched.map((row) => row.id) } } : {}),
    };
    const [items, total, categories] = await Promise.all([
      prisma.article.findMany({ where, select: publicListSelect, orderBy: { publishedAt: "desc" }, skip: query.skip, take: query.limit }),
      prisma.article.count({ where }),
      prisma.article.groupBy({ by: ["category"], where: { status: "PUBLISHED", category: { not: null } }, _count: { _all: true } }),
    ]);
    return {
      items,
      total,
      categories: categories.map((row) => ({ name: row.category as string, count: row._count._all })).sort((a, b) => a.name.localeCompare(b.name, "vi")),
    };
  }

  async getPublicBySlug(slug: string) {
    const article = await prisma.article.findFirst({ where: { slug, status: "PUBLISHED" }, select: publicDetailSelect });
    if (!article) throw new AppError("Không tìm thấy bài viết", 404);
    return article;
  }

  // ---- Dashboard ----

  async listDashboard(query: { stage?: ArticleStage; search?: string; skip: number; limit: number }) {
    const where: Prisma.ArticleWhereInput = {
      ...stageWhere(query.stage),
      ...(query.search ? { title: { contains: query.search, mode: "insensitive" } } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.article.findMany({ where, select: dashboardListSelect, orderBy: { updatedAt: "desc" }, skip: query.skip, take: query.limit }),
      prisma.article.count({ where }),
    ]);
    return { items, total };
  }

  async getById(id: string, actor: Actor) {
    const article = await prisma.article.findUnique({ where: { id }, select: dashboardDetailSelect });
    if (!article) throw new AppError("Không tìm thấy bài viết", 404);
    return { ...article, writtenByMe: await this.hasWritten(article, actor.userId) };
  }

  /** Người viết hoặc đã từng sửa nội dung bài: không được tự duyệt. Người sửa lấy từ nhật ký thao tác. */
  private async hasWritten(article: { id: string; authorId: string | null }, userId: string) {
    if (article.authorId === userId) return true;
    return (await prisma.auditLog.count({ where: { targetType: "ARTICLE", targetId: article.id, action: "ARTICLE_CONTENT_EDITED", actorId: userId } })) > 0;
  }

  async create(input: ArticleInput & { title: string; content: string }, actor: Actor) {
    await this.assertContentImages(input.content);
    const slug = await this.uniqueSlug(input.slug || input.title);
    await this.assertDepartment(input.departmentId);
    const cover = input.imageAssetId ? await MediaAssetService.getUsableAsset(input.imageAssetId) : null;
    const author = await prisma.user.findUnique({ where: { id: actor.userId }, select: { fullName: true } });
    const article = await prisma.$transaction(async (tx) => {
      const article = await tx.article.create({
        data: {
          slug,
          title: input.title,
          summary: blankToNull(input.summary),
          content: input.content,
          category: blankToNull(input.category),
          coverImage: cover?.url ?? null,
          departmentId: input.departmentId || null,
          authorId: actor.userId,
          authorName: author?.fullName ?? null,
        },
        select: dashboardDetailSelect,
      });
      if (cover) await MediaAssetService.attachAsset(cover.id, "ARTICLE", article.id, tx);
      await this.syncImages(article.id, article.content, article.coverImage, tx);
      return article;
    });
    this.refreshKnowledge();
    return article;
  }

  async update(id: string, input: ArticleInput, actor: Actor) {
    const current = await prisma.article.findUnique({
      where: { id },
      select: { status: true, slug: true, title: true, summary: true, content: true, publishedAt: true, updatedAt: true },
    });
    if (!current) throw new AppError("Không tìm thấy bài viết", 404);
    // Bài đã xuất bản đang hiển thị cho người khám và chatbot: chỉ người có quyền xuất bản sửa được.
    if (current.status === "PUBLISHED" && !(await roleHasAnyPermission(actor.role, ["article.publish"]))) {
      throw new AppError("Bài đã xuất bản chỉ quản trị sửa được. Hãy tạo bài nháp mới hoặc nhờ quản trị.", 403);
    }
    if (input.departmentId !== undefined) await this.assertDepartment(input.departmentId);
    if (input.content !== undefined) await this.assertContentImages(input.content, id);

    // Đường dẫn khóa sau lần xuất bản đầu: đổi sẽ làm hỏng liên kết đã chia sẻ, kết quả tìm kiếm và nguồn trích của chatbot.
    const wantsNewSlug = input.slug !== undefined && input.slug !== current.slug;
    if (wantsNewSlug && current.publishedAt) {
      throw new AppError("Đường dẫn không đổi được sau khi bài đã xuất bản", 400);
    }
    const slug = wantsNewSlug ? await this.uniqueSlug(input.slug || input.title || current.title, id) : undefined;

    const contentChanged =
      (input.title !== undefined && input.title !== current.title) ||
      (input.content !== undefined && input.content !== current.content) ||
      (input.summary !== undefined && blankToNull(input.summary) !== blankToNull(current.summary));

    const article = await prisma.$transaction(async (tx) => {
      // Ảnh bìa: đổi hoặc gỡ ảnh không phải đổi nội dung nên không xóa dấu duyệt.
      const cover = input.imageAssetId ? await MediaAssetService.attachAsset(input.imageAssetId, "ARTICLE", id, tx) : input.imageAssetId === null ? null : undefined;
      const updated = await this.writeVersion(tx, id, current.updatedAt, {
        slug,
        title: input.title,
        summary: input.summary === undefined ? undefined : blankToNull(input.summary),
        content: input.content,
        category: input.category === undefined ? undefined : blankToNull(input.category),
        departmentId: input.departmentId === undefined ? undefined : input.departmentId || null,
        coverImage: cover === undefined ? undefined : cover?.url ?? null,
        // Nội dung đổi: dấu duyệt không còn đúng, bài đang xuất bản trở về bản nháp chờ duyệt lại.
        ...(contentChanged ? { reviewedById: null, reviewerName: null, reviewedAt: null, status: "DRAFT" as const } : {}),
      });
      if (cover !== undefined || input.content !== undefined) await this.syncImages(id, updated.content, updated.coverImage, tx);
      if (contentChanged) await AuditLogService.record({ actor, action: "ARTICLE_CONTENT_EDITED", targetType: "ARTICLE", targetId: id }, tx);
      return updated;
    });
    if (contentChanged || current.status === "PUBLISHED") this.refreshKnowledge();
    return { ...article, writtenByMe: await this.hasWritten(article, actor.userId) };
  }

  /**
   * Bác sĩ duyệt nội dung bằng tài khoản của mình; người viết và người đã sửa nội dung không tự duyệt.
   * seenVersion: thời điểm cập nhật của bản bác sĩ đang đọc, để dấu duyệt không gắn vào nội dung chưa đọc.
   */
  async review(id: string, seenVersion: Date, actor: Actor) {
    const article = await prisma.article.findUnique({ where: { id }, select: { id: true, authorId: true } });
    if (!article) throw new AppError("Không tìm thấy bài viết", 404);
    if (await this.hasWritten(article, actor.userId)) {
      throw new AppError("Bạn đã viết hoặc sửa bài này nên không tự duyệt được. Hãy nhờ bác sĩ khác duyệt.", 403);
    }
    const reviewer = await prisma.user.findUnique({
      where: { id: actor.userId },
      select: { fullName: true, doctorProfile: { select: { title: true } } },
    });
    if (!reviewer) throw new AppError("Không tìm thấy tài khoản người duyệt", 404);
    const displayName = [reviewer.doctorProfile?.title, reviewer.fullName].filter(Boolean).join(" ");
    return this.writeVersion(prisma, id, seenVersion, { reviewedById: actor.userId, reviewerName: displayName, reviewedAt: new Date() });
  }

  async publish(id: string) {
    const article = await prisma.article.findUnique({ where: { id }, select: { content: true, publishedAt: true, reviewedAt: true, updatedAt: true } });
    if (!article) throw new AppError("Không tìm thấy bài viết", 404);
    if (!article.reviewedAt) throw new AppError("Bài chưa được bác sĩ duyệt nội dung nên chưa xuất bản được", 400);
    if (article.content.trim().length < MIN_PUBLISH_CONTENT) {
      throw new AppError(`Nội dung cần ít nhất ${MIN_PUBLISH_CONTENT} ký tự mới xuất bản được`, 400);
    }
    const published = await this.writeVersion(prisma, id, article.updatedAt, { status: "PUBLISHED", publishedAt: article.publishedAt ?? new Date() });
    this.refreshKnowledge();
    return published;
  }

  /** Gỡ khỏi website và chatbot nhưng giữ dấu duyệt: nội dung không đổi nên xuất bản lại được ngay. */
  async unpublish(id: string) {
    const exists = await prisma.article.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new AppError("Không tìm thấy bài viết", 404);
    const article = await prisma.article.update({ where: { id }, data: { status: "DRAFT" }, select: dashboardDetailSelect });
    this.refreshKnowledge();
    return article;
  }

  async remove(id: string) {
    const exists = await prisma.article.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new AppError("Không tìm thấy bài viết", 404);
    await prisma.$transaction(async (tx) => {
      await tx.article.delete({ where: { id } });
      await MediaAssetService.detachOwnerAssets("ARTICLE", id, undefined, tx);
    });
    this.refreshKnowledge();
  }

  // ---- Nội bộ ----

  /** Chỉ ghi khi bài vẫn là bản đã đọc: dấu duyệt và việc xuất bản luôn đi với đúng nội dung đã kiểm. */
  private async writeVersion(db: Prisma.TransactionClient, id: string, version: Date, data: Prisma.ArticleUncheckedUpdateInput) {
    const { count } = await db.article.updateMany({ where: { id, updatedAt: version }, data });
    if (count === 0) throw new AppError("Bài vừa được sửa ở nơi khác. Vui lòng đọc lại bản mới rồi thực hiện lại.", 409, "ARTICLE_CHANGED");
    return db.article.findUniqueOrThrow({ where: { id }, select: dashboardDetailSelect });
  }

  /** Ảnh trong bài phải là ảnh đã tải lên kho của hệ thống, có mô tả, và không thuộc nội dung khác. Kiểm trước khi ghi. */
  private async assertContentImages(content: string, articleId?: string) {
    const images = findArticleImages(content);
    if (!images.length) return;
    if (images.some((image) => !image.alt)) {
      throw new AppError("Mỗi ảnh trong bài cần có mô tả", 400, "ARTICLE_IMAGE_ALT_REQUIRED");
    }
    const urls = [...new Set(images.map((image) => image.url))];
    const assets = await prisma.mediaAsset.findMany({ where: { url: { in: urls } }, select: { url: true, isUsed: true, ownerType: true, ownerId: true } });
    if (assets.length < urls.length) {
      throw new AppError("Ảnh trong bài phải được tải lên bằng nút chèn ảnh của trình soạn", 400, "ARTICLE_IMAGE_UNKNOWN");
    }
    if (assets.some((asset) => asset.isUsed && (asset.ownerType !== "ARTICLE" || asset.ownerId !== articleId))) {
      throw new AppError("Có ảnh đang dùng ở nội dung khác. Hãy tải ảnh đó lên lại cho bài này.", 409, "ARTICLE_IMAGE_IN_USE");
    }
  }

  /** Đánh dấu mọi ảnh bài đang dùng (bìa và trong nội dung) để không bị dọn; ảnh không còn dùng được trả về kho. */
  private async syncImages(articleId: string, content: string, coverUrl: string | null, tx: Prisma.TransactionClient) {
    const urls = [...new Set([...findArticleImages(content).map((image) => image.url), ...(coverUrl ? [coverUrl] : [])])];
    await tx.mediaAsset.updateMany({ where: { url: { in: urls } }, data: { isUsed: true, ownerType: "ARTICLE", ownerId: articleId } });
    await tx.mediaAsset.updateMany({
      where: { ownerType: "ARTICLE", ownerId: articleId, url: { notIn: urls } },
      data: { isUsed: false, ownerType: null, ownerId: null },
    });
  }

  /** Cập nhật ô tìm kiếm và kho tri thức của chatbot ngay (chỉ đoạn đổi mới được nhúng lại); lỗi không làm hỏng thao tác lưu bài. */
  private refreshKnowledge() {
    PublicSearchService.invalidateIndex();
    runInBackground("article knowledge sync", () => KnowledgeService.sync());
  }

  private async assertDepartment(departmentId?: string | null) {
    if (!departmentId) return;
    const department = await prisma.department.findUnique({ where: { id: departmentId }, select: { id: true } });
    if (!department) throw new AppError("Không tìm thấy chuyên khoa", 404);
  }

  /** Slug chưa dùng: thêm -2, -3... nếu trùng (bỏ qua chính bài đang sửa). */
  private async uniqueSlug(source: string, ignoreId?: string) {
    const base = createSlug(source) || "bai-viet";
    for (let suffix = 1; suffix <= 50; suffix += 1) {
      const slug = suffix === 1 ? base : `${base}-${suffix}`;
      const taken = await prisma.article.findUnique({ where: { slug }, select: { id: true } });
      if (!taken || taken.id === ignoreId) return slug;
    }
    throw new AppError("Không tạo được đường dẫn bài viết, hãy đổi tiêu đề", 409);
  }
}

export default new ArticleService();
