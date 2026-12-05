import type { ReactNode } from "react";

/**
 * Маленькое кольцо прогресса (как в достижениях). value — доля от 0 до 1; центр — произвольный текст.
 * Дуга дорисовывается классом .ring-draw; при prefers-reduced-motion анимации нет (см. globals.css).
 */
export function ProgressRing({ value, size = 64, textClass = "text-xs", children }: { value: number; size?: number; textClass?: string; children?: ReactNode }) {
  const r = 28;
  const len = 2 * Math.PI * r;
  const part = Math.min(Math.max(value, 0), 1);
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 68 68" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx="34" cy="34" r={r} fill="none" stroke="var(--rule)" strokeWidth="6" />
        {part > 0 && (
          <circle
            className="ring-draw"
            cx="34"
            cy="34"
            r={r}
            fill="none"
            stroke="var(--law)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={len}
            strokeDashoffset={len * (1 - part)}
            style={{ ["--ring-len" as string]: `${len}` }}
          />
        )}
      </svg>
      <span className={`relative font-bold tabular-nums ${textClass}`}>{children}</span>
    </span>
  );
}
