import type { NLUResult } from "../ai/nlu.schema.js";
import ChatbotContextService from "../chatbot.context.js";
import { matchSymptoms, type DepartmentScope } from "../language/symptoms.js";
import type { ChatbotSource } from "../rag/rag.types.js";
import { composeTriageReply } from "../rag/generator.js";
import { loadSourceMeta, sourceMetaKey } from "../rag/source-meta.js";

// Gợi ý chuyên khoa theo triệu chứng: chỉ khi triệu chứng đối chiếu được với phạm vi khám đã duyệt của khoa.
// Không có căn cứ thì nói rõ và đưa về khoa được đánh dấu "đánh giá ban đầu". AI chỉ diễn đạt lại, không chọn khoa.

export type TriageRecommendation = {
  departmentId: string;
  departmentName: string;
  departmentSlug: string | null;
  description: string | null;
  triageDescription: string | null;
  confidence: number;
  matched: boolean;
  fallback: boolean;
  /** Triệu chứng làm căn cứ, lấy từ dữ liệu của khoa. */
  evidence: string[];
};

type Department = DepartmentScope & { slug: string | null };

const toRecommendation = (department: Department, matched: boolean, evidence: string[]): TriageRecommendation => ({
  departmentId: department.id,
  departmentName: department.name,
  departmentSlug: department.slug,
  description: department.description,
  triageDescription: department.triageDescription,
  confidence: matched ? 0.9 : 0.45,
  matched,
  fallback: !matched,
  evidence,
});

class TriageFlow {
  async recommend(message: string, symptoms: string[]): Promise<TriageRecommendation | null> {
    const departments: Department[] = await ChatbotContextService.getDepartments();
    const match = matchSymptoms(departments, message, symptoms);
    if (match) return toRecommendation(match.department, true, match.evidence);
    const fallback = departments.find((department) => department.isTriageFallback);
    return fallback ? toRecommendation(fallback, false, []) : null;
  }

  /** Nguồn của gợi ý: trang chuyên khoa, kèm người duyệt và ngày cập nhật nếu có. */
  async sourceOf(recommendation: TriageRecommendation): Promise<ChatbotSource> {
    const ref = { type: "DEPARTMENT" as const, sourceId: recommendation.departmentId };
    const info = (await loadSourceMeta([ref]).catch(() => null))?.get(sourceMetaKey(ref));
    return {
      id: recommendation.departmentId,
      type: "DEPARTMENT",
      title: recommendation.departmentName,
      url: recommendation.departmentSlug ? `/chuyen-khoa/${recommendation.departmentSlug}` : null,
      ...(info ? { reviewedBy: info.reviewedBy, updatedAt: info.updatedAt } : {}),
    };
  }

  composeReply(input: {
    userMessage: string;
    nlu: NLUResult;
    recommendation: TriageRecommendation;
    fallbackReply: string;
    model?: string;
  }) {
    const { recommendation, nlu } = input;
    return composeTriageReply({
      userMessage: input.userMessage,
      departmentName: recommendation.departmentName,
      fallbackReply: input.fallbackReply,
      model: input.model,
      verifiedData: {
        department: { name: recommendation.departmentName, description: recommendation.triageDescription || recommendation.description },
        matched: recommendation.matched,
        fallback: recommendation.fallback,
        evidence: recommendation.evidence,
        symptoms: nlu.entities.symptoms,
        bodyParts: nlu.entities.bodyParts,
        duration: nlu.entities.duration,
        severity: nlu.entities.severity,
        associatedSymptoms: nlu.entities.associatedSymptoms,
      },
    });
  }
}

export default new TriageFlow();
