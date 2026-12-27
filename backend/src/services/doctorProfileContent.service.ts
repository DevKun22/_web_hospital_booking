import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import { normalizeOptionalString } from "../utils/text.js";
import { stableJson } from "../utils/stableJson.js";
import type { DoctorProfileContent } from "../validations/catalogContent.validation.js";

// Phần giới thiệu công khai của bác sĩ: bác sĩ soạn bản nháp, quản trị duyệt thì mới hiện công khai (ghi người duyệt và ngày cập nhật).
// Người có quyền duyệt tự sửa thì có hiệu lực ngay; người chỉ có quyền sửa danh mục thì không đổi được phần này.

const contentSelect = {
  bio: true,
  motto: true,
  careerTimeline: true,
  memberships: true,
  expertise: true,
  profileReviewerName: true,
  profileUpdatedAt: true,
  profileDraft: true,
  profileDraftAt: true,
} satisfies Prisma.DoctorProfileSelect;

const hasContent = (input: DoctorProfileContent) =>
  input.bio !== undefined ||
  input.motto !== undefined ||
  input.careerTimeline !== undefined ||
  input.memberships !== undefined ||
  input.expertise !== undefined;

// Hồ sơ đang lưu, để biết lần lưu này có thật sự đổi phần giới thiệu không (biểu mẫu quản trị gửi cả bộ mỗi lần lưu, kể cả khi chỉ đổi phí khám).
type StoredContent = {
  bio: string | null;
  motto: string | null;
  careerTimeline: unknown;
  memberships: unknown;
  expertise: unknown;
};

const differs = (next: unknown, current: unknown) => next !== undefined && stableJson(next) !== stableJson(current);

const changesContent = (input: DoctorProfileContent, current?: StoredContent) =>
  !current ||
  differs(normalizeOptionalString(input.bio) ?? undefined, current.bio) ||
  differs(normalizeOptionalString(input.motto) ?? undefined, current.motto) ||
  differs(input.careerTimeline, current.careerTimeline) ||
  differs(input.memberships, current.memberships) ||
  differs(input.expertise, current.expertise);

// Dữ liệu ghi thẳng vào hồ sơ khi quản trị tạo hoặc sửa: cột nội dung và dấu "đã duyệt bởi ai, lúc nào".
export const publishedContentData = (input: DoctorProfileContent, reviewerName?: string | null, current?: StoredContent) => ({
  bio: normalizeOptionalString(input.bio),
  motto: normalizeOptionalString(input.motto),
  careerTimeline: input.careerTimeline,
  memberships: input.memberships,
  expertise: input.expertise,
  ...(hasContent(input) && changesContent(input, current) ? { profileUpdatedAt: new Date(), profileReviewerName: reviewerName ?? null } : {}),
});

const orEmpty = (value: unknown) => (value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0) ? null : value);

/**
 * Phần giới thiệu hiện công khai ngay khi lưu ở hồ sơ bác sĩ, nên chỉ người có quyền duyệt mới được đổi (kể cả xóa trắng).
 * Người khác vẫn lưu được phí khám, chuyên khoa... khi phần giới thiệu giữ nguyên.
 */
export const assertCanPublishContent = (input: DoctorProfileContent, canReview: boolean, current?: StoredContent) => {
  if (canReview) return;
  const changed = (["bio", "motto", "careerTimeline", "memberships", "expertise"] as const).some((field) => {
    if (input[field] === undefined) return false;
    const next = typeof input[field] === "string" ? input[field].trim() : input[field];
    return stableJson(orEmpty(next)) !== stableJson(orEmpty(current?.[field]));
  });
  if (changed) throw new AppError("Phần giới thiệu công khai của bác sĩ cần người có quyền duyệt. Bác sĩ tự soạn và gửi duyệt trong tài khoản của mình.", 403, "PROFILE_REVIEW_REQUIRED");
};

class DoctorProfileContentService {
  private async profileOfUser(userId: string) {
    const profile = await prisma.doctorProfile.findUnique({ where: { userId }, select: { id: true, ...contentSelect } });
    if (!profile) throw new AppError("Tài khoản này chưa có hồ sơ bác sĩ", 404);
    return profile;
  }

  async getMine(userId: string) {
    return this.profileOfUser(userId);
  }

  // Lưu (ghi đè) bản nháp chờ duyệt. Bản nháp là ảnh chụp đầy đủ phần bác sĩ được sửa, nên giao diện luôn gửi cả bộ.
  async saveDraft(userId: string, draft: DoctorProfileContent) {
    const profile = await this.profileOfUser(userId);
    if (!hasContent(draft)) throw new AppError("Chưa có nội dung nào để gửi duyệt", 400);
    return prisma.doctorProfile.update({
      where: { id: profile.id },
      data: { profileDraft: draft as Prisma.InputJsonValue, profileDraftAt: new Date() },
      select: contentSelect,
    });
  }

  async discardDraft(userId: string) {
    const profile = await this.profileOfUser(userId);
    return prisma.doctorProfile.update({
      where: { id: profile.id },
      data: { profileDraft: Prisma.DbNull, profileDraftAt: null },
      select: contentSelect,
    });
  }

  async listPending() {
    return prisma.doctorProfile.findMany({
      where: { profileDraftAt: { not: null } },
      orderBy: { profileDraftAt: "asc" },
      select: { id: true, slug: true, title: true, user: { select: { fullName: true } }, ...contentSelect },
    });
  }

  async approve(profileId: string, reviewerName: string) {
    const profile = await prisma.doctorProfile.findUnique({ where: { id: profileId }, select: { id: true, profileDraft: true } });
    if (!profile) throw new AppError("Không tìm thấy hồ sơ bác sĩ", 404);
    if (!profile.profileDraft) throw new AppError("Không có bản nháp nào chờ duyệt", 409, "NO_PENDING_DRAFT");

    const draft = profile.profileDraft as DoctorProfileContent;
    return prisma.doctorProfile.update({
      where: { id: profileId },
      data: {
        ...publishedContentData(draft, reviewerName),
        profileDraft: Prisma.DbNull,
        profileDraftAt: null,
      },
      select: contentSelect,
    });
  }

  async reject(profileId: string) {
    const profile = await prisma.doctorProfile.findUnique({ where: { id: profileId }, select: { id: true, profileDraft: true } });
    if (!profile) throw new AppError("Không tìm thấy hồ sơ bác sĩ", 404);
    if (!profile.profileDraft) throw new AppError("Không có bản nháp nào chờ duyệt", 409, "NO_PENDING_DRAFT");
    return prisma.doctorProfile.update({
      where: { id: profileId },
      data: { profileDraft: Prisma.DbNull, profileDraftAt: null },
      select: contentSelect,
    });
  }
}

export default new DoctorProfileContentService();
