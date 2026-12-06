/**
 * Маскот «Сигма» — фиолетовый кругляш с антенной-сигмой. Свой персонаж школы (не чужой).
 * Настроение меняет рот, глаза и анимацию: idle — покачивается, happy — прыгает, sad — поникает, think — смотрит вверх.
 * Только SVG и CSS-классы из globals.css: без JS, работает и в серверных, и в клиентских компонентах.
 */
export type MascotMood = "idle" | "happy" | "sad" | "think";

const ANIM: Record<MascotMood, string> = { idle: "mascot-idle", happy: "mascot-happy", sad: "mascot-sad", think: "mascot-idle" };

export function Mascot({ mood = "idle", size = 72, className = "", label }: { mood?: MascotMood; size?: number; className?: string; label?: string }) {
  const mouth =
    mood === "happy" ? (
      <path d="M38 62 Q50 76 62 62 Z" fill="#0b0c10" />
    ) : mood === "sad" ? (
      <path d="M40 68 Q50 60 60 68" fill="none" stroke="#0b0c10" strokeWidth="3.5" strokeLinecap="round" />
    ) : mood === "think" ? (
      <path d="M43 66 L57 64" fill="none" stroke="#0b0c10" strokeWidth="3.5" strokeLinecap="round" />
    ) : (
      <path d="M41 63 Q50 70 59 63" fill="none" stroke="#0b0c10" strokeWidth="3.5" strokeLinecap="round" />
    );
  const look = mood === "think" ? -3 : mood === "sad" ? 2 : 0;
  return (
    <span
      className={`inline-block origin-bottom ${ANIM[mood]} ${className}`}
      style={{ width: size, height: size }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg viewBox="0 0 100 100" width={size} height={size}>
        {/* антенна-сигма */}
        <path d="M44 10 H58 M45 10 L52 17 L45 24 H58" fill="none" style={{ stroke: "var(--law)" }} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M51 24 V30" style={{ stroke: "var(--law)" }} strokeWidth="3.5" strokeLinecap="round" />
        {/* тело */}
        <path d="M50 30 C78 30 88 48 88 64 C88 82 72 92 50 92 C28 92 12 82 12 64 C12 48 22 30 50 30 Z" style={{ fill: "var(--law-2)" }} />
        <path d="M24 74 C30 84 40 88 50 88" fill="none" style={{ stroke: "var(--law)" }} strokeWidth="3" strokeLinecap="round" opacity=".6" />
        {/* щёки */}
        <ellipse cx="30" cy="62" rx="6" ry="3.5" fill="#ff9f7a" opacity={mood === "sad" ? 0.25 : 0.55} />
        <ellipse cx="70" cy="62" rx="6" ry="3.5" fill="#ff9f7a" opacity={mood === "sad" ? 0.25 : 0.55} />
        {/* глаза */}
        {mood === "happy" ? (
          <>
            <path d="M32 50 Q37 44 42 50" fill="none" stroke="#0b0c10" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M58 50 Q63 44 68 50" fill="none" stroke="#0b0c10" strokeWidth="3.5" strokeLinecap="round" />
          </>
        ) : (
          <>
            <ellipse cx="37" cy={50 + look} rx="5" ry={mood === "sad" ? 4 : 6} fill="#0b0c10" />
            <ellipse cx="63" cy={50 + look} rx="5" ry={mood === "sad" ? 4 : 6} fill="#0b0c10" />
            <circle cx="38.5" cy={47.5 + look} r="1.6" fill="#fff" />
            <circle cx="64.5" cy={47.5 + look} r="1.6" fill="#fff" />
          </>
        )}
        {mood === "sad" && (
          <>
            <path d="M30 41 L42 44" stroke="#0b0c10" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M70 41 L58 44" stroke="#0b0c10" strokeWidth="2.5" strokeLinecap="round" />
          </>
        )}
        {mouth}
      </svg>
    </span>
  );
}
