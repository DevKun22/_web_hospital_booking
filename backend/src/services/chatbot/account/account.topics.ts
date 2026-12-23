import { SUBJECT_KEYS, SUBJECTS, subjectOf, type Period, type SubjectKey } from "../language/lexicon.js";

// Phần từ điển nói về dữ liệu tài khoản, cho bộ tra cứu tài khoản và lời nhắc AI. Tên gọi và trạng thái khai báo ở language/lexicon.ts.

type AccountKey<K extends SubjectKey = SubjectKey> = K extends SubjectKey ? ((typeof SUBJECTS)[K]["group"] extends "ACCOUNT" ? K : never) : never;
export type AccountTopic = AccountKey;

export const isAccountTopic = (key: unknown): key is AccountTopic => SUBJECT_KEYS.includes(key as SubjectKey) && subjectOf(key as SubjectKey).group === "ACCOUNT";
const ACCOUNT_TOPIC_KEYS = SUBJECT_KEYS.filter(isAccountTopic);

export const statusesOf = (topic: AccountTopic) => Object.entries(subjectOf(topic).statuses ?? {});
export const ACCOUNT_STATUS_KEYS = [...new Set(ACCOUNT_TOPIC_KEYS.flatMap((topic) => statusesOf(topic).map(([key]) => key)))];

export const accountTopicPrompt = () =>
  ACCOUNT_TOPIC_KEYS.map((key) => {
    const statuses = statusesOf(key).map(([status, def]) => `${status} (${def.label})`);
    return `- ${key}: ${subjectOf(key).description}.${statuses.length ? ` Trạng thái: ${statuses.join(", ")}.` : ""}`;
  }).join("\n");

export type AccountPeriod = { from: string; to: string; label: string };

const shift = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Khoảng ngày tính theo ngày Việt Nam truyền vào. */
export const periodRange = (period: Period | null, today: string): AccountPeriod | null => {
  if (!period) return null;
  if (period === "TODAY") return { from: today, to: today, label: "hôm nay" };
  if (period === "YESTERDAY") return { from: shift(today, -1), to: shift(today, -1), label: "hôm qua" };
  if (period === "THIS_WEEK") {
    const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
    return { from: shift(today, -weekday), to: shift(today, 6 - weekday), label: "tuần này" };
  }
  const first = `${today.slice(0, 7)}-01`;
  if (period === "THIS_MONTH") return { from: first, to: `${today.slice(0, 7)}-31`, label: "tháng này" };
  const last = shift(first, -1);
  return { from: `${last.slice(0, 7)}-01`, to: last, label: "tháng trước" };
};
