import { freshSchemaDb } from "./support/schema-template";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const TOKEN = "123456789:" + "A".repeat(35);
const ADMIN_CHAT = "-1001234567890";

type Mods = { alerts: typeof import("../src/lib/alerts") };
let m: Mods;
const sent: string[] = [];

beforeAll(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ent-alerts-"));
  process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
  process.env.TELEGRAM_BOT_TOKEN = TOKEN;
  process.env.ADMIN_TELEGRAM_CHAT_ID = ADMIN_CHAT;
  freshSchemaDb(process.env.DATABASE_URL.replace(/^file:/, ""));
  m = { alerts: await import("../src/lib/alerts") };
});

beforeEach(() => {
  sent.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      if (String(url).includes("/sendMessage")) {
        const body = JSON.parse(String(init.body ?? "{}"));
        sent.push(String(body.text));
        return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    }),
  );
});

describe("очистка текста для администратора", () => {
  it("email, телефон и длинные токены заменяются, query-строка отрезается", () => {
    const text = m.alerts.scrubForAlert(
      "ошибка на /reset?token=abcdefABCDEF1234567890abcdefABCDEF12 для ivan.petrov@mail.kz, тел +7 701 123 45 67",
    );
    expect(text).not.toContain("ivan.petrov");
    expect(text).toContain("[email]");
    expect(text).not.toContain("701");
    expect(text).toContain("[phone]");
    expect(text).not.toContain("abcdef");
    expect(text).not.toContain("?token");
  });

  it("длинный текст обрезается, чтобы сообщение не разрасталось", () => {
    expect(m.alerts.scrubForAlert("x".repeat(5000)).length).toBeLessThanOrEqual(600);
  });

  it("ключ дедупликации стабилен для одинаковой ошибки и разный для другой", () => {
    const a = m.alerts.alertKey("server", "TypeError", "x is undefined", "/plans");
    expect(a).toBe(m.alerts.alertKey("server", "TypeError", "x is undefined", "/plans"));
    expect(a).not.toBe(m.alerts.alertKey("server", "TypeError", "y is undefined", "/plans"));
    expect(a).toMatch(/^server:[0-9a-f]{16}$/);
  });
});

describe("сообщения администратору", () => {
  it("одинаковая ошибка уходит не чаще раза в 10 минут", async () => {
    const t0 = 1_000_000;
    expect(await m.alerts.alertAdmin("k1", "первая", t0)).toBe(true);
    expect(await m.alerts.alertAdmin("k1", "вторая", t0 + 9 * 60_000)).toBe(false);
    expect(await m.alerts.alertAdmin("k1", "третья", t0 + 10 * 60_000)).toBe(true);
    expect(sent).toHaveLength(2);
    expect(sent[0]).toContain("первая");
  });

  it("разные ошибки не мешают друг другу", async () => {
    const t0 = 5_000_000;
    expect(await m.alerts.alertAdmin("a", "one", t0)).toBe(true);
    expect(await m.alerts.alertAdmin("b", "two", t0)).toBe(true);
    expect(sent).toHaveLength(2);
  });

  it("ошибка сервера: в сообщении нет query и email, адрес без id", async () => {
    await m.alerts.reportServerError(new Error("сбой для ivan@mail.kz на /reset?token=SECRET123456789012345678901234"), "/reset/0f3a2b1c-0000-4000-8000-000000000000?token=SECRET123456789012345678901234");
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toContain("SECRET");
    expect(sent[0]).not.toContain("ivan@");
    expect(sent[0]).toContain(":id");
  });

  it("клиентская ошибка уходит с адресом экрана", async () => {
    await m.alerts.reportClientAlert("ReferenceError: foo is not defined", "/plans/pay/0f3a2b1c-0000-4000-8000-000000000000");
    expect(sent[0]).toContain("/plans/pay/:id");
    expect(sent[0]).toContain("ReferenceError");
  });
});
