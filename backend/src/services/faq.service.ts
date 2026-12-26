import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import type { AuditContext } from "../utils/configurationAudit.js";
import { runWithConflictRetry } from "../utils/serializableRetry.js";
import AuditLogService from "./auditLog.service.js";
import { contentOf, needsDoctor, readPending, sameContent, type FAQContent, type FAQPending } from "./faqReview.js";
import { roleHasAnyPermission } from "./rbac.service.js";
import PublicSearchService from "./search/search.service.js";

// Một nguồn hỏi đáp cho trang Hỏi đáp (showOnWeb) và trợ lý Kun (useInChatbot). Nội dung mới nằm ở `pending`, web và Kun vẫn dùng
// bản đã duyệt gần nhất. Mỗi lần duyệt ghi một bản vào AuditLog nên dùng lại được bản cũ.
type FAQInput = Partial<FAQContent> & { order?: number; showOnWeb?: boolean; useInChatbot?: boolean; isActive?: boolean; logId?: string };

const publicFAQSelect = { id: true, question: true, answer: true, category: true, order: true, isActive: true, createdAt: true, updatedAt: true } satisfies Prisma.FAQSelect;
const dashboardFAQSelect = { ...publicFAQSelect, keywords: true, showOnWeb: true, useInChatbot: true, isMedical: true, approvedAt: true, pending: true } satisfies Prisma.FAQSelect;

const VERSION_ACTIONS = ["FAQ_APPROVED", "FAQ_RESTORED"];
const VERSION_LIMIT = 50;

const normalizeKeywords = (keywords: string[]) => Array.from(new Set(keywords.map((keyword) => keyword.trim()).filter(Boolean)));

const toJson = (value: unknown) => value as Prisma.InputJsonObject;

class FAQService {
  async listPublic(query: { category?: string }) {
    return prisma.fAQ.findMany({
      where: { category: query.category, isActive: true, showOnWeb: true, approvedAt: { not: null } },
      select: publicFAQSelect,
      orderBy: [{ order: "asc" }, { createdAt: "desc" }],
    });
  }

  async listForChatbot() {
    return prisma.fAQ.findMany({
      where: { isActive: true, useInChatbot: true, approvedAt: { not: null } },
      select: { id: true, question: true, answer: true, keywords: true },
      orderBy: [{ order: "asc" }, { updatedAt: "desc" }],
      // Kho hỏi đáp nhỏ, do quản trị viên biên soạn.
      take: 200,
    });
  }

  async listDashboard(query: { category?: string; isActive?: boolean }) {
    return prisma.fAQ.findMany({
      where: { category: query.category, isActive: query.isActive },
      select: dashboardFAQSelect,
      orderBy: [{ order: "asc" }, { createdAt: "desc" }],
    });
  }

  /** Các câu chuyên môn đang chờ bác sĩ duyệt. */
  async listForDoctor() {
    const items = await prisma.fAQ.findMany({ where: { pending: { not: Prisma.DbNull } }, select: dashboardFAQSelect, orderBy: { updatedAt: "asc" } });
    return items.filter((faq) => {
      const pending = readPending(faq.pending);
      return pending && !pending.returned && needsDoctor(faq, pending);
    });
  }

  async getById(id: string, client: Prisma.TransactionClient = prisma) {
    const faq = await client.fAQ.findUnique({ where: { id }, select: dashboardFAQSelect });
    if (!faq) throw new AppError("Không tìm thấy câu hỏi đáp", 404);
    return faq;
  }

  private async pendingOf(content: FAQContent, context: AuditContext, logId?: string): Promise<FAQPending> {
    const userId = context.actor!.userId;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } });
    return { ...content, submittedAt: new Date().toISOString(), submittedById: userId, submittedByName: user?.fullName ?? "", ...(logId ? { logId } : {}) };
  }

  /** Câu mới luôn ở trạng thái chờ duyệt: chưa duyệt thì web và Kun chưa thấy. */
  async create(input: Required<Pick<FAQInput, "question" | "answer">> & FAQInput, context: AuditContext) {
    const content: FAQContent = {
      question: input.question,
      answer: input.answer,
      category: input.category ?? null,
      keywords: normalizeKeywords(input.keywords ?? []),
      isMedical: input.isMedical ?? false,
    };
    return prisma.fAQ.create({
      data: {
        ...content,
        order: input.order || 0,
        showOnWeb: input.showOnWeb ?? true,
        useInChatbot: input.useInChatbot ?? true,
        isActive: false,
        approvedAt: null,
        pending: toJson(await this.pendingOf(content, context, input.logId)),
      },
      select: dashboardFAQSelect,
    });
  }

  async update(id: string, input: FAQInput, context: AuditContext) {
    const { logId, order, showOnWeb, useInChatbot, isActive, ...edits } = input;
    const updated = await runWithConflictRetry(() =>
      prisma.$transaction(
        async (tx) => {
          const faq = await this.getById(id, tx);
          if (isActive && !faq.approvedAt) throw new AppError("Câu này chưa được duyệt nên chưa bật được", 409);
          const base = readPending(faq.pending) ?? contentOf(faq);
          const next = contentOf({
            ...contentOf(base),
            ...Object.fromEntries(Object.entries(edits).filter(([, value]) => value !== undefined)),
            ...(edits.keywords ? { keywords: normalizeKeywords(edits.keywords) } : {}),
          });
          const touchesContent = Object.values(edits).some((value) => value !== undefined);
          // Sửa về đúng bản đang dùng thì không còn gì phải duyệt.
          const pending =
            !touchesContent || (sameContent(next, contentOf(base)) && faq.pending)
              ? undefined
              : faq.approvedAt && sameContent(next, contentOf(faq))
                ? Prisma.DbNull
                : toJson(await this.pendingOf(next, context, logId ?? readPending(faq.pending)?.logId));
          return tx.fAQ.update({ where: { id }, data: { order, showOnWeb, useInChatbot, isActive, pending }, select: dashboardFAQSelect });
        },
        { isolationLevel: "Serializable" },
      ),
    );
    PublicSearchService.invalidateIndex();
    return updated;
  }

  /** Quyền duyệt: câu chuyên môn cần bác sĩ; câu khác cần quyền xuất bản. */
  private async assertCanApprove(faq: { isMedical: boolean }, pending: FAQPending | null, context: AuditContext) {
    const medical = needsDoctor(faq, pending);
    if (await roleHasAnyPermission(context.actor?.role, [medical ? "article.review" : "article.publish"])) return;
    throw new AppError(medical ? "Câu này nói về bệnh hoặc thuốc nên phải do bác sĩ duyệt" : "Không có quyền duyệt câu hỏi đáp", 403);
  }

  private async pendingToReview(tx: Prisma.TransactionClient, id: string, submittedAt: string, context: AuditContext) {
    const faq = await this.getById(id, tx);
    const pending = readPending(faq.pending);
    if (!pending || pending.returned) throw new AppError("Câu này không còn bản nào chờ duyệt", 409, "FAQ_CHANGED");
    if (pending.submittedAt !== submittedAt) throw new AppError("Nội dung vừa được sửa. Hãy đọc lại bản mới rồi duyệt.", 409, "FAQ_CHANGED");
    await this.assertCanApprove(faq, pending, context);
    return { faq, pending };
  }

  async approve(id: string, submittedAt: string, context: AuditContext) {
    const approved = await runWithConflictRetry(() =>
      prisma.$transaction(
        async (tx) => {
          const { faq, pending } = await this.pendingToReview(tx, id, submittedAt, context);
          const selfApproved = pending.submittedById === context.actor?.userId;
          // Người soạn không tự duyệt, trừ khi cơ sở chỉ có một quản trị; nhật ký ghi rõ là tự duyệt.
          if (selfApproved && (await tx.user.count({ where: { role: context.actor!.role as "ADMIN", isActive: true, id: { not: context.actor!.userId } } }))) {
            throw new AppError("Người soạn không tự duyệt câu của mình. Nhờ một quản trị khác duyệt giúp.", 409, "FAQ_SELF_APPROVAL");
          }
          await this.keepFirstVersion(tx, faq);
          const content = contentOf(pending);
          await AuditLogService.record({ ...context, action: "FAQ_APPROVED", targetType: "FAQ", targetId: id, meta: toJson({ content, submittedByName: pending.submittedByName, selfApproved }) }, tx);
          return tx.fAQ.update({ where: { id }, data: { ...content, isActive: faq.approvedAt ? undefined : true, approvedAt: new Date(), pending: Prisma.DbNull }, select: dashboardFAQSelect });
        },
        { isolationLevel: "Serializable" },
      ),
    );
    PublicSearchService.invalidateIndex();
    return approved;
  }

  /** Câu có từ trước khi có lịch sử: ghi bản đang dùng làm bản đầu, để sau này còn quay về được. */
  private async keepFirstVersion(tx: Prisma.TransactionClient, faq: Awaited<ReturnType<FAQService["getById"]>>) {
    if (!faq.approvedAt || (await tx.auditLog.count({ where: { targetType: "FAQ", targetId: faq.id, action: { in: VERSION_ACTIONS } } }))) return;
    await tx.auditLog.create({ data: { action: "FAQ_APPROVED", targetType: "FAQ", targetId: faq.id, meta: toJson({ content: contentOf(faq), first: true }), createdAt: faq.approvedAt } });
  }

  async returnForEdit(id: string, submittedAt: string, reason: string, context: AuditContext) {
    return runWithConflictRetry(() =>
      prisma.$transaction(
        async (tx) => {
          const { pending } = await this.pendingToReview(tx, id, submittedAt, context);
          const user = await tx.user.findUnique({ where: { id: context.actor!.userId }, select: { fullName: true } });
          return tx.fAQ.update({ where: { id }, data: { pending: toJson({ ...pending, returned: { reason, byName: user?.fullName ?? "" } }) }, select: dashboardFAQSelect });
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }

  /** Các bản đã dùng, mới nhất trước; bản đang dùng kèm số lần bị chê kể từ lúc áp dụng. */
  async versions(id: string) {
    const faq = await this.getById(id);
    const rows = await prisma.auditLog.findMany({
      where: { targetType: "FAQ", targetId: id, action: { in: VERSION_ACTIONS } },
      orderBy: { createdAt: "desc" },
      take: VERSION_LIMIT,
      select: { id: true, action: true, actorName: true, meta: true, createdAt: true },
    });
    const chunk = await prisma.chatKnowledgeChunk.findUnique({ where: { sourceType_sourceId: { sourceType: "FAQ", sourceId: id } }, select: { id: true } });
    const disliked =
      chunk && faq.approvedAt ? await prisma.chatbotLog.count({ where: { sourceIds: { has: chunk.id }, feedback: "NOT_HELPFUL", createdAt: { gte: faq.approvedAt } } }) : 0;
    return {
      disliked,
      items: rows.map((row, index) => {
        const meta = row.meta as { content: FAQContent; first?: boolean; selfApproved?: boolean; submittedByName?: string };
        return { id: row.id, approvedByName: row.actorName, approvedAt: row.createdAt, restored: row.action === "FAQ_RESTORED", current: index === 0, ...meta };
      }),
    };
  }

  /** Dùng lại một bản đã duyệt trước đây: áp dụng ngay, bản lỗi vẫn nằm trong lịch sử. */
  async restore(id: string, versionId: string, context: AuditContext) {
    const restored = await runWithConflictRetry(() =>
      prisma.$transaction(
        async (tx) => {
          await this.getById(id, tx);
          const version = await tx.auditLog.findFirst({ where: { id: versionId, targetType: "FAQ", targetId: id, action: { in: VERSION_ACTIONS } }, select: { meta: true } });
          if (!version) throw new AppError("Không tìm thấy bản cần dùng lại", 404);
          const { content } = version.meta as unknown as { content: FAQContent };
          await AuditLogService.record({ ...context, action: "FAQ_RESTORED", targetType: "FAQ", targetId: id, meta: toJson({ content }) }, tx);
          return tx.fAQ.update({ where: { id }, data: { ...content, isActive: true, approvedAt: new Date() }, select: dashboardFAQSelect });
        },
        { isolationLevel: "Serializable" },
      ),
    );
    PublicSearchService.invalidateIndex();
    return restored;
  }

  /** Chỉ bỏ được bản nháp chưa từng dùng; câu đã dùng thì "Ngừng dùng" để còn mở lại. */
  async deleteDraft(id: string) {
    const removed = await prisma.fAQ.deleteMany({ where: { id, approvedAt: null } });
    if (removed.count) return;
    await this.getById(id);
    throw new AppError("Câu đã từng được dùng thì không xóa, hãy bấm Ngừng dùng", 409);
  }
}

export default new FAQService();
