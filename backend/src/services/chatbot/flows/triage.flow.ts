import { appScreenOf } from "../rag/source-screen.js";
import ChatbotContextService from "../chatbot.context.js";
import { matchSymptoms, type DepartmentScope } from "../language/symptoms.js";
import type { ChatbotSource } from "../rag/rag.types.js";
import { loadSourceMeta, sourceMetaKey } from "../rag/source-meta.js";

// Gợi ý chuyên khoa theo triệu chứng: chỉ khi triệu chứng đối chiếu được với phạm vi khám đã duyệt của khoa.
// Không có căn cứ thì nói rõ và đưa về khoa được đánh dấu "đánh giá ban đầu". Lời gợi ý là câu soạn sẵn nêu đúng
// căn cứ, không gọi AI viết lại: nhanh hơn, đỡ tốn lượt gọi và không có chỗ cho AI thêm lời khẳng định.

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
    const url = recommendation.departmentSlug ? `/chuyen-khoa/${recommendation.departmentSlug}` : null;
    return {
      id: recommendation.departmentId,
      type: "DEPARTMENT",
      title: recommendation.departmentName,
      url,
      app: appScreenOf({ ...ref, url }),
      ...(info ? { reviewedBy: info.reviewedBy, updatedAt: info.updatedAt } : {}),
    };
  }
}

export default new TriageFlow();
