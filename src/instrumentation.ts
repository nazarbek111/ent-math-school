/** Запускается один раз при старте сервера: если переменные окружения неверны — сервер не поднимется с понятной ошибкой. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getEnv } = await import("@/lib/env");
  getEnv();
}

/** Ошибка сервера → сообщение администратору в Telegram (не чаще раза в 10 минут на одну и ту же ошибку). */
export async function onRequestError(err: unknown, request: { path: string }) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportServerError } = await import("@/lib/alerts");
  await reportServerError(err, request.path).catch(() => undefined);
}
