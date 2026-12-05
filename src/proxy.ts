import { NextResponse, type NextRequest } from "next/server";

const GUEST_COOKIE = "gid";
const YEAR = 60 * 60 * 24 * 365;

/**
 * Content-Security-Policy со свежим nonce на каждый запрос: Next ставит его на свои встроенные скрипты,
 * чужой встроенный скрипт (XSS) без nonce браузер не выполнит. Все страницы динамические — nonce работает.
 * Стили: 'unsafe-inline' остаётся — KaTeX рендерит формулы с атрибутами style, nonce на атрибуты не действует.
 */
function csp(nonce: string): string {
  const dev = process.env.NODE_ENV !== "production";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** Гостевой id в httpOnly cookie (прогресс без регистрации) и CSP с nonce. */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = csp(nonce);
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);

  let guestId: string | null = null;
  if (!request.cookies.get(GUEST_COOKIE)) {
    guestId = crypto.randomUUID();
    // Видно серверным компонентам уже в этом запросе
    const cookie = request.headers.get("cookie");
    headers.set("cookie", `${cookie ? `${cookie}; ` : ""}${GUEST_COOKIE}=${guestId}`);
  }

  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", policy);
  if (guestId) {
    res.cookies.set(GUEST_COOKIE, guestId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: YEAR,
    });
  }
  return res;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|woff2?)$).*)",
      // Предзагрузка ссылок (next/link) не рендерит HTML — CSP ей не нужен
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
