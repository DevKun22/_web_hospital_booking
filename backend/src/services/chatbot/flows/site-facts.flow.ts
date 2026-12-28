import { prisma } from "../../../config/prisma.js";
import FacilityService from "../../facility.service.js";
import SiteSettingsService from "../../siteSettings.service.js";
import type { AIChatbotOutput, ChatBookingDraft } from "../chatbot.types.js";
import type { SubjectKey } from "../language/lexicon.js";
import type { Understanding } from "../language/understand.js";
import type { KnowledgeSourceType, RetrievedChunk } from "../rag/rag.types.js";
import FollowUp from "./follow-up.js";
import { toSources } from "./info.flow.js";

// Giờ làm việc và địa chỉ: đọc thẳng từ thông tin cơ sở, không để AI viết lại. AI từng nói thiếu thứ Bảy dù nguồn ghi đủ.

const SITE_FACTS = new Set<SubjectKey>(["HOURS", "ADDRESS"]);
/** Thứ trong tuần và "mấy giờ": câu trả lời luôn là cả lịch tuần nên không cần hiểu riêng từng từ. */
const TIME_WORDS = new Set(["thu", "chu", "nhat", "cn", "hai", "ba", "tu", "nam", "sau", "bay", "2", "3", "4", "5", "6", "7", "cuoi", "tuan", "may", "gio", "luc", "ngay", "co", "so"]);

/** Câu chỉ hỏi giờ làm việc, địa chỉ; còn chữ khác (tên bác sĩ, dịch vụ) thì để phần tra tri thức trả lời. */
export const askedSiteFacts = (heard: Understanding): SubjectKey[] => {
  const plain = !heard.general && !heard.refused.length && !heard.guessed && !heard.relative && !heard.count && heard.acts.every((act) => act === "WHERE");
  return plain && heard.subjects.length > 0 && heard.subjects.every((key) => SITE_FACTS.has(key)) && heard.unknown.every((word) => TIME_WORDS.has(word))
    ? heard.subjects
    : [];
};

const oneLine = (value: string) => value.split(/[\n·•]+/).map((part) => part.trim()).filter(Boolean).join("; ").replace(/\.$/, "");

/** Đoạn tri thức dùng làm nguồn dẫn, và câu "Chủ nhật: không có lịch khám đặt online" dựng từ ca làm việc của bác sĩ. */
const loadChunks = async (): Promise<RetrievedChunk[]> => {
  const rows = await prisma.chatKnowledgeChunk.findMany({
    where: { sourceId: { in: ["site-contact", "booking-schedule"] } },
    select: { id: true, sourceType: true, sourceId: true, title: true, content: true, url: true },
  });
  return rows.map((row) => ({ chunk: { ...row, sourceType: row.sourceType as KnowledgeSourceType, embedding: null }, score: 1, coverage: 1, similarity: null }));
};

class SiteFactsFlow {
  /** Từng câu về giờ làm việc, địa chỉ và đoạn nguồn đã dùng; mục cơ sở chưa khai thì ghi ở `missing`. */
  async lines(asked: SubjectKey[]): Promise<{ parts: string[]; used: RetrievedChunk[]; missing: boolean }> {
    const keys = asked.filter((key) => SITE_FACTS.has(key));
    if (!keys.length) return { parts: [], used: [], missing: false };
    const site = (await SiteSettingsService.get()).value as { hospitalName?: string | null; address?: string | null; workingHours?: string | null };
    const place = site.hospitalName?.trim() || "cơ sở khám";
    const chunks = await loadChunks();
    const contact = chunks.find((item) => item.chunk.sourceId === "site-contact");
    const schedule = chunks.find((item) => item.chunk.sourceId === "booking-schedule");
    const used = contact ? [contact] : [];
    const parts: string[] = [];
    let missing = false;
    for (const key of keys) {
      const value = key === "HOURS" ? site.workingHours : site.address?.trim() || (await FacilityService.publicAddress());
      if (!value?.trim()) {
        missing = true;
        continue;
      }
      parts.push(`${key === "HOURS" ? "Giờ làm việc" : "Địa chỉ"} của ${place}: ${oneLine(value)}.`);
      const closed = key === "HOURS" ? schedule?.chunk.content.split("\n").find((line) => line.includes("không có lịch khám đặt online")) : undefined;
      if (closed && schedule) {
        parts.push(closed.replace(": không", " không"));
        used.push(schedule);
      }
    }
    return { parts, used, missing };
  }

  /** null: không hỏi giờ hay địa chỉ, hoặc cơ sở chưa khai thông tin đó. */
  async answer(heard: Understanding, draft: ChatBookingDraft, message: string): Promise<{ output: AIChatbotOutput; sourceIds: string[] } | null> {
    const asked = askedSiteFacts(heard);
    if (!asked.length) return null;
    const { parts, used, missing } = await this.lines(asked);
    if (missing) return null;
    const sourceIds = used.map((item) => item.chunk.id);
    const sources = await toSources(used, sourceIds);
    return {
      output: {
        reply: parts.join(" "),
        intent: "GENERAL_HOSPITAL_INFO",
        state: "BOOKING_GUIDE",
        nextStep: "END",
        confidence: 1,
        draft,
        suggestedActions: (await FollowUp.forChunks(used.map((item) => item.chunk), message)).actions,
        sources: sources.length ? sources : undefined,
      },
      sourceIds,
    };
  }
}

export default new SiteFactsFlow();
