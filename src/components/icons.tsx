/** Набор простых линейных иконок 24×24, цвет — currentColor. */
type P = { className?: string };
const base = {
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export const IconHome = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" />
  </svg>
);
export const IconTimeline = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M3 12h18" />
    <circle cx="6" cy="12" r="2" />
    <circle cx="13" cy="12" r="2" />
    <circle cx="19" cy="12" r="1.5" />
    <path d="M6 6v3M13 15v3" />
  </svg>
);
export const IconBook = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z" />
    <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19" />
    <path d="M9 7h6M9 10.5h4" />
  </svg>
);
export const IconChart = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </svg>
);
export const IconTimer = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 2.5M9.5 2h5" />
  </svg>
);
export const IconRepeat = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M4 12a8 8 0 0 1 13.7-5.6L20 9" />
    <path d="M20 4v5h-5" />
    <path d="M20 12a8 8 0 0 1-13.7 5.6L4 15" />
    <path d="M4 20v-5h5" />
  </svg>
);
export const IconFlame = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.6 3.8-8.3.4 1.9 1.3 3 2.6 3.6.2-2.6 1.3-5 3.4-7.1.2 3.2 1.4 5.2 2.7 7 1.2 1.6 1.5 3 1.5 4.8 0 3.6-2.6 6.2-7.5 6.2z" />
  </svg>
);
export const IconFlag = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </svg>
);
export const IconMoon = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
);
export const IconSun = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
export const IconAuto = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 4v16a8 8 0 0 0 0-16z" fill="currentColor" stroke="none" />
  </svg>
);
export const IconSearch = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </svg>
);
export const IconShuffle = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M3 7h3.5c2 0 3 1 4.2 3l2.6 4c1.2 2 2.2 3 4.2 3H21" />
    <path d="M3 17h3.5c1.3 0 2.2-.4 3-1.2M14.5 8.2c.8-.8 1.7-1.2 3-1.2H21" />
    <path d="m18 4 3 3-3 3M18 14l3 3-3 3" />
  </svg>
);
export const IconUser = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
  </svg>
);
export const IconUsers = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c0-3.5 2.9-5.7 6.5-5.7s6.5 2.2 6.5 5.7" />
    <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.6c2.1.6 3.5 2.4 3.5 5.4" />
  </svg>
);
export const IconFormula = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M17 5H7l6 7-6 7h10" />
  </svg>
);
export const IconInfo = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M4 19V7l8-4 8 4v12" />
    <path d="M9 19v-5h6v5M3 19h18" />
  </svg>
);
export const IconBell = ({ className }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z" />
    <path d="M10 20a2 2 0 0 0 4 0" />
  </svg>
);
