import { TZ_OFFSET_MS, type HeatCell } from "@/lib/activity";
import { t, type Lang } from "@/lib/i18n";

const LEVEL = ["bg-rule/60", "bg-law/25", "bg-law/50", "bg-law/75", "bg-law"] as const;

function dayLabel(day: number, lang: Lang) {
  const ts = day * 86_400_000 - TZ_OFFSET_MS + 12 * 3_600_000;
  return new Date(ts).toLocaleDateString(lang === "kz" ? "kk-KZ" : "ru-RU", { day: "numeric", month: "long", timeZone: "Asia/Almaty" });
}

/** Тепловая карта занятий: колонка = неделя (пн сверху), клетка = день. */
export function Heatmap({ cols, lang }: { cols: HeatCell[][]; lang: Lang }) {
  return (
    <div>
      {/* Колонки растягиваются на всю ширину карточки, клетки — квадратные */}
      <div
        className="grid max-w-xl gap-[3px]"
        style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }}
        role="img"
        aria-label={t(lang, "activityLegend")}
      >
        {cols.map((col, i) => (
          <div key={i} className="grid gap-[3px]">
            {col.map((c) => (
              <span
                key={c.day}
                title={c.isFuture ? undefined : `${dayLabel(c.day, lang)}: ${t(lang, "answersCount", { n: c.count })}`}
                className={`block aspect-square rounded-[3px] ${c.isFuture ? "opacity-0" : LEVEL[c.level]}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">
        {t(lang, "less")}
        {LEVEL.map((l) => (
          <span key={l} className={`block h-2.5 w-2.5 rounded-[2px] ${l}`} aria-hidden />
        ))}
        {t(lang, "more")}
      </div>
    </div>
  );
}
