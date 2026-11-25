/** Кольцо прогресса цели дня. При выполнении замыкается и меняет цвет. */
export function GoalRing({ value, goal, size = 88 }: { value: number; goal: number; size?: number }) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(value / goal, 1);
  const done = value >= goal;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--rule)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={done ? "var(--good)" : "var(--law)"}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: "stroke-dasharray 600ms ease-out" }}
      />
      <text
        x="50%"
        y="50%"
        dominantBaseline="central"
        textAnchor="middle"
        fill="var(--ink)"
        fontSize={size * (`${value}/${goal}`.length > 5 ? 0.21 : 0.26)}
        fontWeight={700}
        fontFamily="var(--font-sans)"
      >
        {value}/{goal}
      </text>
    </svg>
  );
}
