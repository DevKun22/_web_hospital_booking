import { prisma } from "../../../config/prisma.js";
import { foldVietnamese } from "../rules/text-normalizer.js";
import type { NLUResult } from "../ai/nlu.schema.js";
import type { ChatBookingDraft } from "../chatbot.types.js";
import { mentionOf, nearDepartmentInside, nearNames, type NamedKind } from "../language/near-names.js";

type ResolvedEntities = { patch: Partial<ChatBookingDraft> };

export type NamedItem = { id: string; name: string; departmentId?: string };
/** Tên người dùng gọi mà không khớp mục nào: kèm các mục nghe gần giống (có thể trống). */
export type UnclearName = { kind: NamedKind; heard: string; items: NamedItem[] };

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
   * Gọi khi không đối chiếu được tên nào: người dùng có nhắc tới một khoa, bác sĩ hay gói mà Kun không nhận ra không?
   * Trả `exact` khi tên đó đúng là một mục (AI bỏ sót), `unclear` khi phải hỏi lại, null khi câu không gọi tên gì.
   */
  async unrecognized(message: string, entities: NLUResult["entities"]): Promise<{ exact: Partial<ChatBookingDraft> } | { unclear: UnclearName } | null> {
    const named = (["department", "doctor", "package"] as const).find((kind) => entities[`${kind}Name`]);
    const said = named ? entities[`${named}Name`]! : null;
    const spoken = mentionOf(message);
    const mentions = [spoken, named && said ? { kind: named, heard: said, words: said.split(/\s+/) } : null].filter((item) => item !== null);
    for (const { kind, heard, words } of mentions) {
      const items = await this.namesOf(kind);
      const called = words.join(" ");
      const exact = findByName(called, items, (item) => item.name);
      if (exact && kind === "department") return { exact: { departmentId: exact.id } };
      if (exact && kind === "doctor") return { exact: { doctorId: exact.id, departmentId: exact.departmentId, serviceMode: "DOCTOR_ONLY" } };
      if (exact) return { exact: { packageId: exact.id, departmentId: exact.departmentId, serviceMode: "PACKAGE" } };
      // Đúng tên nhưng trùng nhiều mục ("gói tổng quát"): luồng đặt lịch đưa danh sách để chọn.
      if (items.some((item) => nameWords(called).every((word) => nameWords(item.name).includes(word)))) return null;
      const near = nearNames(kind, words, items, (item) => item.name);
      if (near.length) return { unclear: { kind, heard, items: near } };
    }
    const inside = nearDepartmentInside(message, await this.namesOf("department"), (item) => item.name);
    if (inside) return { unclear: { kind: "department", ...inside } };
    // Không giống mục nào: chỉ nói "chưa tìm thấy" khi chắc đó là một cái tên. "Bác sĩ" và "gói" hay đi với lời tả
    // ("bác sĩ giỏi", "gói sức khỏe định kỳ") nên tên bác sĩ phải do AI xác nhận, còn gói thì đưa luôn danh sách gói.
    const missing = mentions.find((item) => item.kind === "department" || (item.kind === "doctor" && item !== spoken));
    return missing ? { unclear: { kind: missing.kind, heard: missing.heard, items: [] } } : null;
  }

  private async namesOf(kind: NamedKind): Promise<NamedItem[]> {
    if (kind === "department") return prisma.department.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" }, take: 200 });
    if (kind === "package") {
      const rows = await prisma.package.findMany({ where: { isActive: true }, select: { id: true, name: true, departmentId: true }, orderBy: { name: "asc" }, take: 200 });
      return rows.map((row) => ({ ...row, departmentId: row.departmentId ?? undefined }));
    }
    const doctors = await prisma.doctorProfile.findMany({
      where: { isAvailable: true, user: { isActive: true } },
      select: { id: true, departmentId: true, user: { select: { fullName: true } } },
      orderBy: { user: { fullName: "asc" } },
      take: 200,
    });
    return doctors.map(({ user, ...doctor }) => ({ ...doctor, name: user.fullName }));
  }
}

export default new ChatbotEntityResolver();