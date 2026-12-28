import { prisma } from "../../../config/prisma.js";
import { foldVietnamese } from "../rules/text-normalizer.js";
import type { NLUResult } from "../ai/nlu.schema.js";
import type { ChatBookingDraft } from "../chatbot.types.js";
import { isDescription, isSaid, type Mention, type NamedItem, type NamedKind } from "../language/name-reader.js";

type ResolvedEntities = { patch: Partial<ChatBookingDraft> };

/** Phần tên chưa chắc trong câu: phải hỏi lại trước khi làm tiếp. */
export type UnclearName = { kind: NamedKind; heard: string; status: "NEAR" | "MANY" | "UNKNOWN" | "SEVERAL"; items: NamedItem[] };

const KINDS = ["department", "doctor", "package"] as const satisfies NamedKind[];

const NAME_FILLERS = new Set(["bác", "sĩ", "bs", "ths", "ts", "pgs", "gs", "cki", "ckii", "khoa", "chuyên", "gói", "khám", "dr"].flatMap((word) => [word, foldVietnamese(word)]));

const nameWords = (text: string) => (text.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !NAME_FILLERS.has(word));

/**
 * Mục có đúng tên người dùng gọi: khớp trọn từ, có dấu thì phải đúng dấu ("mặt" không phải "mắt").
 * Không khớp, hoặc nhiều mục cùng khớp ngang nhau thì trả undefined để người dùng tự chọn, không lấy bừa mục đầu tiên.
 */
export const findByName = <T>(query: string | null | undefined, items: T[], nameOf: (item: T) => string): T | undefined => {
  const asked = nameWords(query ?? "");
  if (!asked.length) return undefined;
  const accented = asked.some((word) => foldVietnamese(word) !== word);
  const form = (word: string) => (accented ? word : foldVietnamese(word));
  const wanted = new Set(asked.map(form));
  const ranked = items
    .map((item) => {
      const name = new Set(nameWords(nameOf(item)).map(form));
      const nameHasAll = [...wanted].every((word) => name.has(word));
      const queryHasAll = name.size > 0 && [...name].every((word) => wanted.has(word));
      // Câu gõ không dấu mà còn từ thừa thì chưa đủ chắc.
      return { item, score: nameHasAll && queryHasAll ? 3 : nameHasAll ? 2 : queryHasAll && accented ? 1 : 0 };
    })
    .filter((candidate) => candidate.score > 0)
    .sort((x, y) => y.score - x.score);
  return ranked[1]?.score === ranked[0]?.score ? undefined : ranked[0]?.item;
};

class ChatbotEntityResolver {
  async resolve(result: NLUResult): Promise<ResolvedEntities> {
    const [departments, packages, doctors] = await Promise.all([
      result.entities.departmentName
        ? prisma.department.findMany({
            where: { isActive: true },
            select: { id: true, name: true, slug: true },
            take: 200,
          })
        : Promise.resolve([]),
      result.entities.packageName
        ? prisma.package.findMany({
            where: { isActive: true },
            select: { id: true, name: true, slug: true, departmentId: true },
            take: 200,
          })
        : Promise.resolve([]),
      result.entities.doctorName
        ? prisma.doctorProfile.findMany({
            where: { isAvailable: true, user: { isActive: true } },
            select: {
              id: true,
              departmentId: true,
              user: { select: { fullName: true } },
            },
            take: 200,
          })
        : Promise.resolve([]),
    ]);

    const department = findByName(result.entities.departmentName, departments, (item) => item.name);
    const packageItem = findByName(result.entities.packageName, packages, (item) => item.name);
    const doctor = findByName(result.entities.doctorName, doctors, (item) => item.user.fullName);

    // Chỉ đưa ID vào draft sau khi khớp database; không tin trực tiếp tên từ AI.
    const patch: Partial<ChatBookingDraft> = {
      departmentId:
        department?.id || packageItem?.departmentId || doctor?.departmentId,
      departmentSlug: department?.slug || undefined,
      packageId: packageItem?.id,
      packageSlug: packageItem?.slug || undefined,
      serviceMode: packageItem ? "PACKAGE" : doctor ? "DOCTOR_ONLY" : undefined,
      doctorId: doctor?.id,
      date: result.entities.date || undefined,
      timePeriod: result.entities.timePeriod || undefined,
      symptoms: result.entities.symptoms,
      bodyParts: result.entities.bodyParts,
      symptomDuration: result.entities.duration || undefined,
      symptomSeverity: result.entities.severity || undefined,
      associatedSymptoms: result.entities.associatedSymptoms,
      reason: result.entities.reason || undefined,
    };

    return { patch };
  }

  /**
   * Gộp tên đọc từ câu với tên AI đưa ra: chữ người dùng nói là căn cứ, AI chỉ bổ sung khi câu không gọi tên loại đó.
   * Tên bác sĩ AI đưa ra mà câu không có chữ nào của tên đó là AI đoán, bỏ đi.
   */
  reconcile(entities: NLUResult["entities"], names: Mention[], message: string, reference: boolean): { entities: NLUResult["entities"]; unclear: UnclearName | null } {
    const next = { ...entities };
    let unclear: UnclearName | null = null;
    for (const kind of KINDS) {
      const field = `${kind}Name` as const;
      const own = names.filter((item) => item.kind === kind);
      const clear = own.filter((item) => item.status === "CLEAR");
      const doubt = own.find((item) => item.status !== "CLEAR");
      const guessed = kind === "doctor" && entities.doctorName && !reference && !isSaid(entities.doctorName, message);
      if (guessed) next.doctorName = null;
      if (!own.length) continue;
      if (clear.length > 1 && kind !== "package") unclear ??= { kind, heard: clear.map((item) => item.heard).join(", "), status: "SEVERAL", items: clear.map((item) => item.items[0]) };
      if (clear.length) {
        next[field] = clear[0].items[0].name;
        if (!doubt || doubt.status === "UNKNOWN") continue;
      }
      // Gói trùng tên hoặc không có: luồng đặt lịch đưa danh sách gói để chọn. Bác sĩ không có tên trong danh mục thì cần AI xác nhận
      // đó là tên người (hoặc viết hoa như tên riêng), vì sau "bác sĩ" hay có lời tả ("bác sĩ giỏi").
      if (!doubt || (kind === "package" && doubt.status !== "NEAR")) continue;
      // Gọi "bác Bình" thì chắc là gọi người, không cần xác nhận.
      if (doubt.status === "UNKNOWN" && kind === "doctor" && !next.doctorName && isDescription(doubt)) continue;
      if (!clear.length) next[field] = null;
      unclear ??= { kind, heard: doubt.heard, status: doubt.status as "NEAR" | "MANY" | "UNKNOWN", items: doubt.items };
    }
    return { entities: next, unclear };
  }
}

export default new ChatbotEntityResolver();