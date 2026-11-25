/** Запускается один раз при старте сервера: если переменные окружения неверны — сервер не поднимется с понятной ошибкой. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getEnv } = await import("@/lib/env");
  getEnv();
}
