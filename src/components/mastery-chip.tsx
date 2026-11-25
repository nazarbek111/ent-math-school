import type { TopicMastery } from "@/lib/mastery";
import { t, type Lang } from "@/lib/i18n";

const STYLE: Record<TopicMastery["level"], string> = {
  new: "bg-paper text-muted",
  weak: "bg-bad-tint text-bad",
  ok: "bg-pending-tint text-pending",
  strong: "bg-good-tint text-good",
};
const KEY = { new: "levelNew", weak: "levelWeak", ok: "levelOk", strong: "levelStrong" } as const;

export function MasteryChip({ mastery, lang }: { mastery: TopicMastery; lang: Lang }) {
  // Начал тему, но ответов ещё мало для вывода — не пишем «не начата»
  const key = mastery.level === "new" && mastery.answered > 0 ? "levelFew" : KEY[mastery.level];
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${STYLE[mastery.level]}`}>{t(lang, key)}</span>;
}
