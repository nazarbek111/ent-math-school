/**
 * Ключ клиента для лимита по IP.
 * Заголовки X-Forwarded-For / X-Real-IP клиент может подделать, поэтому верим им только за своим прокси (TRUST_PROXY=1).
 * Иначе все попытки идут одним ключом "direct".
 */
export function clientKey(headers: { get(name: string): string | null }, trustProxy: boolean): string {
  if (!trustProxy) return "direct";
  const raw = headers.get("x-forwarded-for") ?? headers.get("x-real-ip") ?? "";
  const first = raw.split(",")[0]?.trim().slice(0, 64);
  return first || "direct";
}
