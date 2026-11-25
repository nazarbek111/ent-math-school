import { describe, expect, it } from "vitest";
import { ADMIN_TOKEN_MIN, parseEnv } from "../src/lib/env";
import { clientKey } from "../src/lib/client-ip";
import { hashToken, isUsable, newInviteCode, newToken, normalizeInviteCode } from "../src/lib/secrets";

describe("parseEnv (проверка .env при старте)", () => {
  it("пустой набор — валиден: почта и ИИ необязательны", () => {
    expect(parseEnv({}).ok).toBe(true);
  });

  it("пустые строки из .env (KEY=) считаются «не задано»", () => {
    const r = parseEnv({ AI_API_KEY: "", AI_BASE_URL: "", RESEND_API_KEY: "", ADMIN_TOKEN: "" });
    expect(r.ok).toBe(true);
  });

  it("ADMIN_TOKEN короче 24 символов — понятная ошибка", () => {
    expect(ADMIN_TOKEN_MIN).toBe(24);
    const r = parseEnv({ ADMIN_TOKEN: "x".repeat(23) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toMatch(/ADMIN_TOKEN.*24/);
  });

  it("ADMIN_TOKEN из 24 символов — проходит", () => {
    expect(parseEnv({ ADMIN_TOKEN: "x".repeat(24) }).ok).toBe(true);
  });

  it("TRUST_PROXY: только 0 или 1", () => {
    expect(parseEnv({ TRUST_PROXY: "1" }).ok).toBe(true);
    expect(parseEnv({ TRUST_PROXY: "true" }).ok).toBe(false);
  });

  it("неверный AI_BASE_URL — ошибка с именем переменной", () => {
    const r = parseEnv({ AI_BASE_URL: "не-ссылка" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toMatch(/AI_BASE_URL/);
  });

  it("RESEND_API_KEY без RESEND_FROM и APP_URL — две ошибки", () => {
    const r = parseEnv({ RESEND_API_KEY: "re_test" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.join(" ")).toMatch(/RESEND_FROM/);
      expect(r.errors.join(" ")).toMatch(/APP_URL/);
    }
  });

  it("почта настроена корректно — проходит", () => {
    const r = parseEnv({ RESEND_API_KEY: "re_test", RESEND_FROM: "ENT <noreply@ent.example.kz>", APP_URL: "https://ent.example.kz" });
    expect(r.ok).toBe(true);
  });

  it("CONTENT_MIN_STATUS вне допустимых значений — ошибка", () => {
    expect(parseEnv({ CONTENT_MIN_STATUS: "all" }).ok).toBe(false);
  });
});

describe("секреты", () => {
  it("токен — 43 символа base64url, каждый новый уникален", () => {
    const a = newToken();
    const b = newToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
  });

  it("хэш токена детерминирован и не равен токену", () => {
    const t = newToken();
    expect(hashToken(t)).toBe(hashToken(t));
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(t)).not.toContain(t);
  });

  it("код приглашения: 10 символов с дефисом, без похожих на 0/O/1/I/L", () => {
    for (let i = 0; i < 50; i++) {
      const code = newInviteCode();
      expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}$/);
    }
  });

  it("ввод кода приводится к виду без дефиса и регистра", () => {
    expect(normalizeInviteCode(" abcde-fghjk ")).toBe("ABCDEFGHJK");
    expect(normalizeInviteCode("ABCDE FGHJK")).toBe("ABCDEFGHJK");
  });

  it("одноразовый секрет: не использован и не истёк", () => {
    const now = 1_000_000;
    expect(isUsable({ expiresAt: now + 1, usedAt: null }, now)).toBe(true);
    expect(isUsable({ expiresAt: now, usedAt: null }, now)).toBe(false); // истёк ровно сейчас
    expect(isUsable({ expiresAt: now + 1000, usedAt: now - 1 }, now)).toBe(false); // уже использован
  });
});
