/** Отправка клиентской ошибки на сервер. Тихо: сбой отправки не должен ломать страницу. */
export function reportClientError(error: { message?: string; stack?: string } | unknown): void {
  try {
    const e = error instanceof Error ? error : null;
    const body = JSON.stringify({
      message: String(e?.message ?? error ?? "unknown").slice(0, 500) || "unknown",
      stack: e?.stack?.slice(0, 4000),
      path: window.location.pathname,
    });
    void fetch("/api/client-errors", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true });
  } catch {
    // ничего: ошибка при отправке ошибки
  }
}
