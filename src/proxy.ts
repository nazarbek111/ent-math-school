import { NextResponse, type NextRequest } from "next/server";

const GUEST_COOKIE = "gid";
const YEAR = 60 * 60 * 24 * 365;

/** Каждому посетителю — гостевой id в httpOnly cookie, чтобы сохранять прогресс без регистрации. */
export function proxy(request: NextRequest) {
  if (request.cookies.get(GUEST_COOKIE)) return NextResponse.next();

  const id = crypto.randomUUID();
  request.cookies.set(GUEST_COOKIE, id); // видно серверным компонентам уже в этом запросе
  const res = NextResponse.next({ request });
  res.cookies.set(GUEST_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: YEAR,
  });
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|woff2?)$).*)"],
};
