import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { RelatedRecords, VisitLink, VisitTodo } from "@/lib/patient-portal-types";

const CARD = "rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-5";
const ROW = "flex min-h-11 items-center justify-between gap-3 rounded-lg border p-3 text-sm hover:border-[var(--public-primary)]";

export const PATHS: Record<Exclude<VisitLink["kind"], "prescriptions"> | "prescription", string> = {
  appointment: "/tai-khoan/lich-hen/",
  invoice: "/tai-khoan/hoa-don/",
  record: "/tai-khoan/ho-so-suc-khoe/ket-qua/",
  prescription: "/tai-khoan/ho-so-suc-khoe/don-thuoc/",
};

export const visitLinkHref = (link: VisitLink, appointmentId: string) =>
  link.kind !== "prescriptions"
    ? `${PATHS[link.kind]}${link.id}`
    : link.id
      ? `${PATHS.prescription}${link.id}`
      : `/tai-khoan/ho-so-suc-khoe?tab=prescriptions&lich=${appointmentId}`;

/** Việc người khám còn phải làm sau lần khám; `except` bỏ việc mà chính màn đang mở đã nói. */
export function VisitTodos({ related, except }: { related?: RelatedRecords; except?: VisitTodo["target"]["kind"] }) {
  const todos = related?.todos?.filter((todo) => todo.target.kind !== except) ?? [];
  if (!todos.length) return null;
  return (
    <section className={CARD} aria-labelledby="viec-con-lai">
      <h2 id="viec-con-lai" className="text-base font-bold">Bạn còn {todos.length} việc</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {todos.map((todo) => (
          <li key={`${todo.kind}-${todo.target.id}`}>
            <Link href={`${PATHS[todo.target.kind]}${todo.target.id}`} className={`${ROW} h-full border-[var(--public-warning)]`}>
              <span className="min-w-0">
                <span className="block font-semibold text-[var(--public-warning)]">{todo.title}</span>
                <span className="block">{todo.detail}</span>
                <span className="block text-xs text-[var(--public-muted)]">{todo.hint}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Các hồ sơ của cùng một lần khám kèm tình trạng do máy chủ tính; mục đang xem thì ẩn. */
export function RelatedLinks({ related, current }: { related?: RelatedRecords; current: "appointment" | "invoice" | "record" | "prescription" }) {
  // Đang xem một đơn mà lần khám có nhiều đơn thì vẫn cần đường sang các đơn còn lại.
  const links = related?.links?.filter((link) => link.kind !== current && !(current === "prescription" && link.kind === "prescriptions" && link.id)) ?? [];
  if (!related || !links.length) return null;
  return (
    <section className={CARD}>
      <h2 className="text-base font-bold">{current === "appointment" ? "Hồ sơ lần khám" : "Thuộc lần khám"}</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {links.map((link) => (
          <li key={link.kind}>
            <Link href={visitLinkHref(link, related.appointmentId)} className={`${ROW} h-full border-[var(--public-border)]`}>
              <span className="min-w-0">
                <span className="block font-semibold">{link.label}</span>
                <span className="block text-xs text-[var(--public-muted)]">{link.note}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
