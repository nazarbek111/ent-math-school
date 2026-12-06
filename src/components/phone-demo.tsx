"use client";

import { useEffect, useState } from "react";
import { Mascot, type MascotMood } from "@/components/mascot";

/**
 * Демо на витрине: «телефон» сам решает задачу log₂(x − 1) = 3.
 * Цикл: вопрос → ученик нажимает 8 (тряска, разбор ловушки) → нажимает 9 (конфетти, «+1») → снова.
 * Для prefers-reduced-motion — статичный кадр с разбором ловушки, без таймера.
 */
export type PhoneCopy = {
  label: string;
  task: string;
  equation: string;
  optA: string;
  optB: string;
  trap: string;
  win: string;
  plus: string;
};

type Phase = "q" | "trap" | "win";

const NEXT: Record<Phase, Phase> = { q: "trap", trap: "win", win: "q" };
const HOLD_MS: Record<Phase, number> = { q: 1600, trap: 3200, win: 3400 };
const MOOD: Record<Phase, MascotMood> = { q: "idle", trap: "sad", win: "happy" };
const COLORS = ["var(--law)", "var(--pending)", "var(--pen)", "var(--good)"];
// Разлёт конфетти: фиксированные направления, чтобы серверный и клиентский рендер совпадали
const BITS = [
  [-54, -46], [-22, -62], [14, -58], [48, -40], [60, -8], [-62, -6], [-30, -28], [30, -30],
].map(([x, y], i) => ({ x, y, c: COLORS[i % COLORS.length] }));

export function PhoneDemo({ copy }: { copy: PhoneCopy }) {
  const [phase, setPhase] = useState<Phase>("q");
  const [reduced, setReduced] = useState(false);

  // Статичный кадр, если пользователь просит меньше движения: показываем разбор ловушки и не запускаем цикл
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setReduced(true);
      setPhase("trap");
    }
  }, []);

  useEffect(() => {
    if (reduced) return;
    const id = setTimeout(() => setPhase((p) => NEXT[p]), HOLD_MS[phase]);
    return () => clearTimeout(id);
  }, [phase, reduced]);

  const shownTrap = phase === "trap";
  const shownWin = phase === "win";

  return (
    <div role="region" aria-label={copy.label} className="relative mx-auto w-full max-w-[300px]">
      <div className="rounded-[34px] border border-rule bg-sheet-2 p-3 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.6)]">
        <div className="flex min-h-[420px] flex-col rounded-[26px] bg-sheet p-5">
          <p className="text-xs font-semibold text-muted">{copy.task}</p>
          <p className="mt-2 font-serif text-2xl font-bold tracking-tight">{copy.equation}</p>

          <div className="mt-5 grid gap-3">
            <div
              className={`rounded-2xl border-2 px-4 py-4 text-left font-serif text-xl font-bold ${
                shownTrap ? "shake border-bad bg-bad-tint text-bad" : "border-rule bg-paper text-ink"
              }`}
            >
              {copy.optA}
            </div>
            <div
              className={`relative rounded-2xl border-2 px-4 py-4 text-left font-serif text-xl font-bold ${
                shownWin ? "border-law bg-law-tint text-law" : "border-rule bg-paper text-ink"
              }`}
            >
              {copy.optB}
              {shownWin && (
                <span key="plus" className="float-up absolute top-1/2 right-4 -translate-y-1/2 font-serif text-lg font-bold text-law">
                  {copy.plus}
                </span>
              )}
            </div>
          </div>

          {/* Разбор: ловушка или подтверждение */}
          <div
            className={`mt-5 min-h-[88px] rounded-2xl p-3 text-sm leading-snug ${
              shownTrap ? "border border-bad bg-bad-tint text-ink" : shownWin ? "border border-law bg-law-tint font-semibold text-ink" : "bg-paper text-ink"
            }`}
          >
            {phase === "q" && <p className="text-muted">{copy.trap}</p>}
            {shownTrap && <p>{copy.trap}</p>}
            {shownWin && <p>{copy.win}</p>}
          </div>

          <div className="relative mt-auto flex items-end justify-between pt-4">
            <Mascot mood={reduced ? "sad" : MOOD[phase]} size={64} />
            {shownWin && (
              <span className="pointer-events-none absolute inset-0" aria-hidden>
                {BITS.map((b, i) => (
                  <span
                    key={i}
                    className="confetti-bit absolute top-1/2 left-1/2 h-2 w-1.5 rounded-[2px]"
                    style={{ ["--x" as string]: `${b.x}px`, ["--y" as string]: `${b.y}px`, background: b.c }}
                  />
                ))}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
