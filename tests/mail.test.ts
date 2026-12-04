import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Mail = typeof import("../src/lib/mail");
let mail: Mail;
let mode: "ok" | "api-error" | "network" = "ok";
const calls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];

beforeAll(async () => {
  process.env.DATABASE_URL = "file:/nonexistent-mail-test.db";
  process.env.RESEND_API_KEY = "re_test_0123456789abcdef";
  process.env.RESEND_FROM = "Школа <noreply@example.test>";
  process.env.APP_URL = "https://ent.example.test";
  mail = await import("../src/lib/mail");
});

beforeEach(() => {
  calls.length = 0;
  mode = "ok";
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      if (mode === "network") throw new Error("getaddrinfo ENOTFOUND api.resend.com");
      calls.push({ url: String(url), headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
      return new Response(mode === "api-error" ? "{}" : "{}", { status: mode === "api-error" ? 500 : 200 });
    }),
  );
});

describe("почта (Resend)", () => {
  it("публичная ссылка строится от APP_URL", () => {
    expect(mail.publicUrl("/reset?token=x")).toBe("https://ent.example.test/reset?token=x");
    expect(mail.mailEnabled()).toBe(true);
  });

  it("письмо уходит на API с ключом и адресом отправителя из env", async () => {
    expect(await mail.sendMail("ученик@example.test", "Тема", "Текст")).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://api.resend.com/emails");
    expect(calls[0]!.headers.Authorization).toBe("Bearer re_test_0123456789abcdef");
    expect(calls[0]!.body).toMatchObject({ from: "Школа <noreply@example.test>", to: ["ученик@example.test"], subject: "Тема", text: "Текст" });
  });

  it("ошибка API или сети не роняет запрос: возвращаем false", async () => {
    mode = "api-error";
    expect(await mail.sendMail("a@example.test", "s", "t")).toBe(false);
    mode = "network";
    expect(await mail.sendMail("a@example.test", "s", "t")).toBe(false);
  });
});
