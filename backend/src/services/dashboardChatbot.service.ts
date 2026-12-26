import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import { causeOf, REVIEW_VIEWS, reviewWhere, type ReviewView } from "./chatbotReview.js";

const participantSelect = { select: { id: true, fullName: true, phone: true, role: true } } satisfies Prisma.UserDefaultArgs;

const logSelect = {
  id: true,
  sessionId: true,
  message: true,
  response: true,
  intent: true,
  sourceIds: true,
  feedback: true,
  feedbackReason: true,
  noInformation: true,
  resolution: true,
  resolvedAt: true,
  trace: true,
  createdAt: true,
  user: participantSelect,
} satisfies Prisma.ChatbotLogSelect;

type LogRow = Prisma.ChatbotLogGetPayload<{ select: typeof logSelect }>;

/** Vết xử lý chỉ để suy ra nguyên nhân; không gửi nguyên vết ra màn hình. */
const withCause = ({ trace, ...log }: LogRow) => ({ ...log, cause: causeOf({ ...log, trace }) });

class DashboardChatbotService {
  /**
   * Vết xử lý của một lượt trò chuyện theo mã vết (traceId người dùng hoặc nhật ký máy chủ cung cấp). Vết chỉ có mã, nhãn, điểm số
   * và thời gian; không có nội dung tin nhắn hay thông tin lịch hẹn. Chỉ người có quyền chatbot.view gọi được (xem route).
   */
  async getTrace(traceId: string) {
    const log = await prisma.chatbotLog.findFirst({
      where: { trace: { path: ["traceId"], equals: traceId } },
      select: { id: true, sessionId: true, intent: true, sourceIds: true, noInformation: true, feedback: true, createdAt: true, trace: true },
    });
    if (!log) throw new AppError("Không tìm thấy vết xử lý", 404);
    return log;
  }

  /** Danh sách câu trả lời theo nhóm cần xem, kèm số câu của từng nhóm. Tìm theo tin nhắn, câu trả lời, tên hoặc số điện thoại. */
  async listLogs(query: { view?: ReviewView; search?: string; page?: number; limit?: number }) {
    const page = Math.max(query.page || 1, 1);
    const limit = Math.min(Math.max(query.limit || 20, 1), 100);
    const text = query.search ? { contains: query.search, mode: "insensitive" as const } : null;
    const search: Prisma.ChatbotLogWhereInput = text ? { OR: [{ message: text }, { response: text }, { user: { is: { OR: [{ phone: text }, { fullName: text }] } } }] } : {};
    const where = { AND: [reviewWhere(query.view ?? "all"), search] };

    const [items, total, ...counts] = await prisma.$transaction([
      prisma.chatbotLog.findMany({ where, select: logSelect, orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit }),
      prisma.chatbotLog.count({ where }),
      ...REVIEW_VIEWS.map((view) => prisma.chatbotLog.count({ where: reviewWhere(view) })),
      prisma.chatbotLog.count({ where: { feedback: "HELPFUL" } }),
      prisma.chatbotLog.count({ where: { feedback: "NOT_HELPFUL" } }),
    ]);
    const [helpful, notHelpful] = counts.slice(REVIEW_VIEWS.length);

    return {
      items: items.map(withCause),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      counts: Object.fromEntries(REVIEW_VIEWS.map((view, index) => [view, counts[index]])) as Record<ReviewView, number>,
      rating: { helpful, notHelpful },
    };
  }

  /** Đánh dấu đã xử lý; các câu hỏi giống hệt còn chờ được đánh dấu cùng lúc. `null` là mở lại đúng câu này. */
  async resolveLog(id: string, resolution: "ANSWERED" | "RULE" | "NO_ACTION" | null) {
    const log = await prisma.chatbotLog.findUnique({ where: { id }, select: { message: true } });
    if (!log) throw new AppError("Không tìm thấy câu trò chuyện", 404);
    if (!resolution) {
      await prisma.chatbotLog.update({ where: { id }, data: { resolution: null, resolvedAt: null } });
      return { count: 1 };
    }
    const data = { resolution, resolvedAt: new Date() };
    const [, same] = await prisma.$transaction([
      prisma.chatbotLog.update({ where: { id }, data }),
      prisma.chatbotLog.updateMany({ where: { AND: [reviewWhere("todo"), { id: { not: id }, message: { equals: log.message, mode: "insensitive" } }] }, data }),
    ]);
    return { count: same.count + 1 };
  }

  async getSessionById(id: string) {
    const session = await prisma.chatbotSession.findUnique({
      where: { id },
      select: { id: true, isActive: true, expiresAt: true, createdAt: true, updatedAt: true, user: participantSelect, logs: { select: logSelect, orderBy: { createdAt: "asc" } } },
    });
    if (!session) throw new AppError("Không tìm thấy phiên trò chuyện", 404);

    const sources = await prisma.chatKnowledgeChunk.findMany({
      where: { id: { in: [...new Set(session.logs.flatMap((log) => log.sourceIds))] } },
      select: { id: true, sourceType: true, title: true },
    });
    const sourceById = new Map(sources.map((source) => [source.id, source]));
    return {
      ...session,
      // Phiên quá hạn không dùng tiếp được nữa, dù chưa có lượt nào đóng nó.
      isActive: session.isActive && (!session.expiresAt || session.expiresAt > new Date()),
      logs: session.logs.map((log) => ({ ...withCause(log), sources: log.sourceIds.flatMap((sourceId) => sourceById.get(sourceId) ?? []) })),
    };
  }
}

export default new DashboardChatbotService();
