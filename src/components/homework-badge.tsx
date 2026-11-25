import { t, type Lang } from "@/lib/i18n";
import type { HomeworkStatus } from "@/lib/school";

/** Статус домашки: сдано (с баллами), сдано с опозданием, начато, не сдано, просрочено. */
export function HomeworkBadge({ status, dueAt, lang }: { status: HomeworkStatus; dueAt: number; lang: Lang }) {
  const overdue = dueAt < Date.now();
  const score = status.maxPoints ? ` ${status.points}/${status.maxPoints}` : "";
  const [key, cls] =
    status.state === "done"
      ? (["hwStDone", "bg-good-tint text-good"] as const)
      : status.state === "late"
        ? (["hwStLate", "bg-pending-tint text-pending"] as const)
        : status.state === "started"
          ? (overdue ? (["hwStOverdue", "bg-bad-tint text-bad"] as const) : (["hwStStarted", "bg-law-tint text-law"] as const))
          : overdue
            ? (["hwStOverdue", "bg-bad-tint text-bad"] as const)
            : (["hwStTodo", "bg-paper text-muted"] as const);
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`}>
      {t(lang, key)}
      {(status.state === "done" || status.state === "late") && score}
    </span>
  );
}
