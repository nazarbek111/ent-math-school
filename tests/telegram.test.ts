import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "../src/lib/env";
import { hashToken } from "../src/lib/secrets";

vi.mock("server-only", () => ({}));

const TOKEN = "123456789:" + "A".repeat(35);
const CURATOR = "c1000000-0000-4000-8000-000000000001";
const S1 = "51000000-0000-4000-8000-000000000011";
const S2 = "51000000-0000-4000-8000-000000000012";
const S3 = "51000000-0000-4000-8000-000000000013";

type Mods = {
  tg: typeof import("../src/lib/telegram");
  school: typeof import("../src/lib/school");
  db: typeof import("../src/lib/db").db;
  schema: typeof import("../src/lib/db").schema;
};
let m: Mods;

const sent: { chat: string; text: string }[] = [];
let blocked = new Set<string>();

beforeAll(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ent-tg-"));
  process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
  process.env.TELEGRAM_BOT_TOKEN = TOKEN;
  execSync("npx drizzle-kit push --force", { stdio: "pipe", env: { ...process.env }, cwd: path.resolve(import.meta.dirname, "..") });
  const db = (await import("../src/lib/db")).db;
  const schema = (await import("../src/lib/db")).schema;
  m = { tg: await import("../src/lib/telegram"), school: await import("../src/lib/school"), db, schema };

  const now = new Date();
  await db.insert(schema.users).values([
    { id: CURATOR, createdAt: now, name: "Куратор", role: "curator", curatorCode: "AAAAA-BBBBB" },
    { id: S1, createdAt: now, name: "Один", curatorId: CURATOR },
    { id: S2, createdAt: now, name: "Два", curatorId: CURATOR },
    { id: S3, createdAt: now, name: "Три", curatorId: CURATOR },
  ]);
  // Уведомления и домашки — функции Pro: ученики тестов на тарифе
  const end = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  await db.insert(schema.subscriptions).values([S1, S2, S3].map((id) => ({ id: `sub-${id}`, userId: id, plan: "pro" as const, startsAt: now, endsAt: end, source: "manual" as const, createdAt: now })));
});

beforeEach(() => {
  sent.length = 0;
  blocked = new Set();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body ?? "{}"));
      if (String(url).includes("/sendMessage")) {
        sent.push({ chat: String(body.chat_id), text: String(body.text) });
        if (blocked.has(String(body.chat_id)))
          return new Response(JSON.stringify({ ok: false, description: "Forbidden: bot was blocked by the user" }), { status: 403 });
      }
      return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
    }),
  );
});

describe("проверка env для Telegram (без побочных эффектов)", () => {
  it("без токена всё выключено и ошибок нет", () => {
    const r = parseEnv({});
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.env.TELEGRAM_BOT_TOKEN).toBeUndefined();
  });
  it("кривой токен отвергается", () => {
    expect(parseEnv({ TELEGRAM_BOT_TOKEN: "not-a-token" }).ok).toBe(false);
  });
  it("вебхук без секрета или без токена — ошибка", () => {
    expect(parseEnv({ TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_WEBHOOK: "1" }).ok).toBe(false);
    expect(parseEnv({ TELEGRAM_WEBHOOK: "1", TELEGRAM_WEBHOOK_SECRET: "x".repeat(20) }).ok).toBe(false);
  });
});

describe("коды привязки", () => {
  it("в базе только SHA-256, сам код не хранится", async () => {
    const code = await m.tg.createLinkCode(S1, "ru");
    expect(code).toBeTruthy();
    const rows = await m.db.select().from(m.schema.telegramCodes).where(eq(m.schema.telegramCodes.userId, S1));
    expect(rows).toHaveLength(1);
    expect(rows[0].codeHash).toBe(hashToken(code!));
    expect(rows[0].codeHash).not.toBe(code);
  });

  it("новый код гасит старый", async () => {
    const first = await m.tg.createLinkCode(S1, "ru");
    const second = await m.tg.createLinkCode(S1, "kz");
    expect(await m.tg.consumeLinkCode(first!, "9")).toBeNull();
    expect(second).toBeTruthy();
  });

  it("код одноразовый: второе использование не проходит", async () => {
    const code = await m.tg.createLinkCode(S1, "ru");
    expect(await m.tg.consumeLinkCode(code!, "1001")).toBe("ru");
    expect(await m.tg.consumeLinkCode(code!, "1001")).toBeNull();
  });

  it("код живёт 15 минут", async () => {
    const past = Date.now() - 16 * 60 * 1000;
    const code = await m.tg.createLinkCode(S2, "ru", past);
    expect(await m.tg.consumeLinkCode(code!, "1002")).toBeNull();
  });

  it("код куратора не привязывает чат", async () => {
    const code = await m.tg.createLinkCode(CURATOR, "ru");
    expect(code).toBeTruthy();
    expect(await m.tg.consumeLinkCode(code!, "7777")).toBeNull();
  });
});

describe("/start, /stop и отвязка", () => {
  it("/start с кодом привязывает, в ответ — подтверждение", async () => {
    const code = await m.tg.createLinkCode(S2, "kz");
    await m.tg.handleUpdate({ update_id: 1, message: { text: `/start ${code}`, chat: { id: 2002 } } });
    expect((await m.tg.linkFor(S2))?.chatId).toBe("2002");
    expect(sent.at(-1)?.text).toContain("Дайын");
  });

  it("/start с мусорным кодом — отказ, привязки нет", async () => {
    await m.tg.handleUpdate({ update_id: 2, message: { text: "/start bogus", chat: { id: 3003 } } });
    expect(await m.tg.linkFor(S3)).toBeNull();
    expect(sent.at(-1)?.text).toContain("15 минут");
  });

  it("/stop отвязывает чат", async () => {
    await m.tg.handleUpdate({ update_id: 3, message: { text: "/stop", chat: { id: 2002 } } });
    expect(await m.tg.linkFor(S2)).toBeNull();
  });

  it("отвязка кнопкой в профиле", async () => {
    const code = await m.tg.createLinkCode(S2, "ru");
    await m.tg.consumeLinkCode(code!, "2222");
    expect(await m.tg.linkFor(S2)).not.toBeNull();
    await m.tg.unlinkUser(S2);
    expect(await m.tg.linkFor(S2)).toBeNull();
  });
});

describe("уведомления: дедупликация и блокировка бота", () => {
  const H = 60 * 60 * 1000;

  it("ученики с привязкой получают уведомления по одному разу, остальным ничего не уходит", async () => {
    // S1 и S3 привязаны, S2 — нет
    for (const [uid, chat] of [
      [S1, "1001"],
      [S3, "3333"],
    ] as const) {
      const code = await m.tg.createLinkCode(uid, "ru");
      await m.tg.consumeLinkCode(code!, chat);
    }
    const now = Date.now();
    const hw = await m.school.createHomework(CURATOR, { topicId: null, dueAt: new Date(now + 3 * 24 * H), comment: null, taskCount: null, studentIds: null });
    expect(hw.ok).toBe(true);
    const soon = await m.school.createHomework(CURATOR, { topicId: null, dueAt: new Date(now + 6 * H), comment: null, taskCount: null, studentIds: null });
    expect(soon.ok).toBe(true);
    await m.school.sendChatMessage({ id: CURATOR, role: "curator", curatorId: null }, S1, "Секрет: тексты не должны уйти");

    await m.school.sendReminders(now);
    const first = await m.school.dispatchTelegram(now);
    // S1: новая домашка ×2, напоминание ×1, сообщение ×1 (4); S3: новая домашка ×2, напоминание ×1 (3)
    expect(first.sent).toBe(7);
    expect(sent.every((x) => x.chat !== "2222")).toBe(true);
    // Текст сообщения куратора не передаётся
    expect(sent.some((x) => x.text.includes("Секрет"))).toBe(false);
    expect(sent.some((x) => x.text.includes("Текст — на сайте") || x.text.includes("Мәтінін"))).toBe(true);

    const second = await m.school.dispatchTelegram(now);
    expect(second.sent).toBe(0);
    expect(sent).toHaveLength(7);
  });

  it("сообщение в тот же 30-минутный интервал — второго уведомления нет", async () => {
    const before = sent.length;
    await m.school.sendChatMessage({ id: CURATOR, role: "curator", curatorId: null }, S1, "Ещё одно");
    await m.school.dispatchTelegram(Date.now());
    expect(sent.length).toBe(before);
  });

  it("бот заблокирован: привязка снимается, уведомлений не сохраняем", async () => {
    blocked.add("3333");
    await m.school.sendChatMessage({ id: CURATOR, role: "curator", curatorId: null }, S3, "Привет");
    const r = await m.school.dispatchTelegram(Date.now() + 40 * 60 * 1000);
    // S1 получает уведомление о сообщении из нового 30-минутного окна; S3 — ни одного (бот заблокирован)
    expect(r.sent).toBe(1);
    expect(await m.tg.linkFor(S3)).toBeNull();
  });

  it("выключенный Telegram не шлёт ничего", async () => {
    // Токен задан в тесте, поэтому проверяем сам путь без привязок: после отвязки всех учеников рассылки нет
    await m.tg.unlinkUser(S1);
    sent.length = 0;
    const r = await m.school.dispatchTelegram(Date.now() + 2 * 60 * 60 * 1000);
    expect(r.sent).toBe(0);
    expect(sent).toHaveLength(0);
  });
});
