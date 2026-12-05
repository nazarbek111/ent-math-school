"use client";

import { useEffect, useState } from "react";

/**
 * Кольцо прогноза балла: дуга дорисовывается, число считается от нуля. Цель — фиолетовая засечка на кольце.
 * value null — прогноза ещё нет (показываем «—» и пустое кольцо).
 */
export function ScoreRing({ value, max, target, label, sub }: { value: number | null; max: number; target: number | null; label: string; sub: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (value === null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - start) / 1300, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(eased * value));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const r = 80;
  const len = 2 * Math.PI * r;
  const part = value === null ? 0 : Math.min(value / max, 1);
  const targetAt = target === null ? null : Math.min(target / max, 1);
  return (
    <div className="relative mx-auto h-[220px] w-[220px]">
      <svg viewBox="0 0 220 220" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="110" cy="110" r={r} fill="none" stroke="var(--rule)" strokeWidth="16" />
        <circle
          className="ring-draw"
          cx="110"
          cy="110"
          r={r}
          fill="none"
          stroke="var(--law)"
          strokeWidth="16"
          strokeLinecap="round"
          strokeDasharray={len}
          strokeDashoffset={len * (1 - part)}
          style={{ ["--ring-len" as string]: `${len}` }}
        />
        {targetAt !== null && (
          <circle cx="110" cy="110" r={r} fill="none" stroke="var(--history)" strokeWidth="16" strokeLinecap="round" strokeDasharray={`3 ${len}`} strokeDashoffset={-len * targetAt} />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xs text-muted">{label}</span>
        <span className="font-serif text-[4.2rem] leading-none font-bold tracking-[-0.05em] tabular-nums">{value === null ? "—" : shown}</span>
        <span className="mt-1 text-sm text-muted">{sub}</span>
      </div>
    </div>
  );
}
