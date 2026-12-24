import { matchSymptoms, type DepartmentScope } from "../services/chatbot/language/symptoms.js";
import { decide, understand } from "../services/chatbot/language/understand.js";

// Chấm bộ hiểu câu (chưa dùng AI) theo từng nhóm tình huống; dùng chung cho lệnh đo chỉ số và test tự động.

export type SituationCase = {
  message: string;
  operation: string;
  subjects?: string[];
  statuses?: string[];
  period?: string;
  relative?: boolean;
  /** Chữ phải có trong câu trả lời (không phân biệt dấu): chấm cả nội dung khi đo trên hệ thống thật, không chỉ ý định. */
  mustMention?: string[];
  entities?: { departmentName?: string; doctorName?: string; packageName?: string };
};
export type Situation = { name: string; needsAI?: boolean; cases: SituationCase[] };

type Reading = { operation: string; subjects: string[]; statuses: string[] };

const INFO = new Set(["ASK_INFORMATION", "ASK_POLICY"]);
const same = (a: string[], b: string[]) => [...new Set(a)].sort().join() === [...new Set(b)].sort().join();
/** Xem lịch hẹn và tra cứu tài khoản mục lịch hẹn là cùng một dữ liệu, chỉ khác dạng thẻ. */
const normalize = (reading: Reading): Reading =>
  reading.operation === "LOOKUP_APPOINTMENT" ? { ...reading, operation: "LOOKUP_ACCOUNT", subjects: ["APPOINTMENT"] } : reading;

/** Đúng ý định; có nhãn mục, trạng thái, thời gian, người thân thì các phần đó cũng phải đúng. */
const isCorrect = (item: SituationCase, predicted: Reading, sure: boolean) => {
  const actual = normalize(predicted);
  const expected = normalize({ operation: item.operation, subjects: item.subjects ?? [], statuses: item.statuses ?? [] });
  if (INFO.has(actual.operation) && INFO.has(expected.operation)) return true;
  if (actual.operation !== expected.operation) return false;
  // Màn không có trong hệ thống: đúng khi không khẳng định là có.
  if (expected.operation === "OPEN_SCREEN" && !expected.subjects.length) return !sure;
  if (!item.subjects) return true;
  const heard = understand(item.message);
  return (
    same(actual.subjects, expected.subjects) &&
    same(actual.statuses, expected.statuses) &&
    (item.period ?? null) === heard.period &&
    Boolean(item.relative) === heard.relative
  );
};

export type SituationScore = {
  name: string;
  total: number;
  /** Trả lời ngay không cần AI. */
  instant: number;
  instantWrong: number;
  /** Đúng khi AI không hoạt động. */
  offline: number;
  offlineWrong: number;
  errors: string[];
};

export const scoreSituation = (situation: Situation): SituationScore => {
  const score: SituationScore = { name: situation.name, total: situation.cases.length, instant: 0, instantWrong: 0, offline: 0, offlineWrong: 0, errors: [] };
  for (const item of situation.cases) {
    const heard = understand(item.message);
    const decision = decide(heard);
    if (!decision) continue;
    const correct = isCorrect(item, { ...decision, statuses: heard.statuses.map((status) => status.key) }, decision.sure);
    if (decision.sure) score[correct ? "instant" : "instantWrong"] += 1;
    score[correct ? "offline" : "offlineWrong"] += 1;
    if (!correct) score.errors.push(`${item.message} → ${decision.operation} ${decision.subjects.join(",")} (đúng: ${item.operation} ${(item.subjects ?? []).join(",")})`);
  }
  return score;
};

export type SymptomSet = {
  departments: DepartmentScope[];
  groups: { name: string; cases: { message: string; department: string | null }[] }[];
};

/** Chọn khoa theo triệu chứng khi chưa có AI: đúng khoa có căn cứ, hoặc không chọn khoa nào khi không có căn cứ. */
export const scoreSymptoms = ({ departments, groups }: SymptomSet) =>
  groups.map(({ name, cases }) => {
    const errors = cases.flatMap(({ message, department }) => {
      const actual = matchSymptoms(departments, message)?.department.name ?? null;
      return actual === department ? [] : [`${message} → ${actual ?? "không rõ"} (đúng: ${department ?? "không rõ"})`];
    });
    return { name, total: cases.length, correct: cases.length - errors.length, errors };
  });
