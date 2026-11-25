import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Модули с server-only не должны падать в тестах (не Server Component)
vi.mock("server-only", () => ({}));

type Mods = {
  school: typeof import("../src/lib/school");
  db: typeof import("../src/lib/db").db;
  schema: typeof import("../src/lib/db").schema;
};

let m: Mods;
const CURATOR = "c0000000-0000-4000-8000-000000000001";
const OTHER_CURATOR = "c0000000-0000-4000-8000-000000000002";
const S1 = "51000000-0000-4000-8000-000000000001";
const S2 = "51000000-0000-4000-8000-000000000002";
const S3 = "51000000-0000-4000-8000-000000000003";
const FUTURE = Date.now() + 3 * 24 * 60 * 60 * 1000;
/** Подписка Pro на месяц — чтобы тесты о платных функциях шли у платного ученика */
const paidPro = (userId: string, now: Date) => ({ id: `sub-${userId}`, userId, plan: "pro" as const, startsAt: now, endsAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), source: "manual" as const, createdAt: now });

beforeAll(async () => {
  // Отдельная временная база: local.db не трогаем
  const dir = mkdtempSync(path.join(tmpdir(), "ent-school-"));
  process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
  execSync("npx drizzle-kit push --force", {
    stdio: "pipe",
    env: { ...process.env },
    cwd: path.resolve(import.meta.dirname, ".."),
  });
  const db = (await import("../src/lib/db")).db;
  const schema = (await import("../src/lib/db")).schema;
  m = { school: await import("../src/lib/school"), db, schema };

  const now = new Date();
  await db.insert(schema.subjects).values({ id: "math", nameRu: "Математика", nameKz: "Математика", sortOrder: 1 });
  await db.insert(schema.topics).values({
    id: "alg-x",
    subjectId: "math",
    sectionRu: "Алгебра",
    sectionKz: "Алгебра",
    nameRu: "Тема",
    nameKz: "Тақырып",
    sortOrder: 1,
  });
  for (let i = 0; i < 12; i++) {
    const qid = `q-${i}`;
    await db.insert(schema.questions).values({
      id: qid,
      topicId: "alg-x",
      type: "single",
      promptRu: `Задача ${i}`,
      explanationRu: "Разбор",
      sourceTitle: "Тест",
      status: "draft",
      updatedAt: now.toISOString(),
    });
    await db.insert(schema.options).values([
      { id: `${qid}-a`, questionId: qid, textRu: "1", isCorrect: true, sortOrder: 0 },
      { id: `${qid}-b`, questionId: qid, textRu: "2", isCorrect: false, sortOrder: 1 },
    ]);
  }
  await db.insert(schema.users).values([
    { id: CURATOR, createdAt: now, name: "Куратор", role: "curator", curatorCode: "AAAAA-BBBBB" },
    { id: OTHER_CURATOR, createdAt: now, name: "Другой", role: "curator", curatorCode: "CCCCC-DDDDD" },
    { id: S1, createdAt: now, name: "Один", curatorId: CURATOR },
    { id: S2, createdAt: now, name: "Два", curatorId: CURATOR },
    { id: S3, createdAt: now, name: "Три", curatorId: OTHER_CURATOR },
  ]);
  // Ученики с тарифом Pro: тесты про домашку и чат проверяют функции Pro (этап 4)
  await db.insert(schema.subscriptions).values([S1, S2, S3].map((id) => paidPro(id, now)));
}, 120_000);

describe("индивидуальная домашка", () => {
  let hwId = "";

  it("выдать только выбранным: чужой ученик отбрасывается", async () => {
    const res = await m.school.createHomework(CURATOR, {
      topicId: "alg-x",
      dueAt: new Date(FUTURE),
      comment: null,
      taskCount: 7,
      studentIds: [S1, S3],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    hwId = res.id;
    const rows = await m.db.select().from(m.schema.homeworkStudents);
    expect(rows).toEqual([{ homeworkId: hwId, studentId: S1 }]);
  });

  it("если выбраны только чужие — не создаём", async () => {
    const res = await m.school.createHomework(CURATOR, { topicId: null, dueAt: new Date(FUTURE), comment: null, taskCount: null, studentIds: [S3] });
    expect(res).toEqual({ ok: false, reason: "nobody" });
  });

  it("у второго ученика её нет в списке, у первого — с числом задач", async () => {
    const forS1 = await m.school.listHomeworkForStudent(S1, CURATOR, "ru");
    const forS2 = await m.school.listHomeworkForStudent(S2, CURATOR, "ru");
    expect(forS1.map((h) => h.id)).toContain(hwId);
    expect(forS2.map((h) => h.id)).not.toContain(hwId);
    expect(forS1.find((h) => h.id === hwId)?.taskCount).toBe(7);
  });

  it("второй ученик не может начать чужую индивидуальную домашку", async () => {
    expect(await m.school.startHomework(S2, CURATOR, hwId)).toBeNull();
  });

  it("назначенный начинает попытку ровно на заданное число задач", async () => {
    const attemptId = await m.school.startHomework(S1, CURATOR, hwId);
    expect(attemptId).toBeTruthy();
    const [a] = await m.db.select().from(m.schema.attempts).where(eq(m.schema.attempts.id, attemptId!));
    expect(JSON.parse(a.questionIds)).toHaveLength(7);
    expect(a.homeworkId).toBe(hwId);
  });

  it("куратор видит домашку только со списком назначенных", async () => {
    const list = await m.school.listHomeworkForCurator(CURATOR, "ru");
    const hw = list.find((h) => h.id === hwId);
    expect(hw?.individual).toBe(true);
    expect(hw?.students.map((s) => s.id)).toEqual([S1]);
  });
});

describe("двусторонний чат", () => {
  it("ученик пишет своему куратору, куратор — только своему ученику", async () => {
    expect(await m.school.sendChatMessage({ id: S1, role: "student", curatorId: CURATOR }, null, "Не понимаю логарифмы")).toBe(true);
    expect(await m.school.sendChatMessage({ id: CURATOR, role: "curator", curatorId: null }, S3, "Чужой")).toBe(false);
    expect(await m.school.sendChatMessage({ id: CURATOR, role: "curator", curatorId: null }, S1, "Разберём в четверг")).toBe(true);
  });

  it("ученик без куратора писать не может", async () => {
    expect(await m.school.sendChatMessage({ id: S2, role: "student", curatorId: null }, null, "Привет")).toBe(false);
  });

  it("у каждой стороны свои непрочитанные: куратор видит сообщение ученика, ученик — ответ куратора", async () => {
    expect(await m.school.unreadChatCount({ id: S1, role: "student", curatorId: CURATOR })).toBe(1);
    expect(await m.school.unreadChatCount({ id: CURATOR, role: "curator", curatorId: null })).toBe(1);
    const fromStudents = await m.school.unreadFromStudents(CURATOR);
    expect(fromStudents.get(S1)).toBe(1);
  });

  it("сообщения видны обеим сторонам с правильным признаком «моё»", async () => {
    const forStudent = await m.school.chatMessages(CURATOR, S1, "student");
    expect(forStudent.map((x) => x.mine)).toEqual([true, false]);
    const forCurator = await m.school.chatMessages(CURATOR, S1, "curator");
    expect(forCurator.map((x) => x.mine)).toEqual([false, true]);
  });

  it("открыв чат, собеседник отмечает сообщения прочитанными — свои не трогает", async () => {
    await m.school.markChatRead(CURATOR, S1, "student");
    expect(await m.school.unreadChatCount({ id: S1, role: "student", curatorId: CURATOR })).toBe(0);
    // Ученик не отметил сообщение ученика самим собой — у куратора оно всё ещё непрочитано
    expect(await m.school.unreadChatCount({ id: CURATOR, role: "curator", curatorId: null })).toBe(1);
    await m.school.markChatRead(CURATOR, S1, "curator");
    expect(await m.school.unreadChatCount({ id: CURATOR, role: "curator", curatorId: null })).toBe(0);
  });

  it("уведомления: непрочитанных нет, но домашка новая — есть", async () => {
    const items = await m.school.listNotifications({ id: S1, role: "student", curatorId: CURATOR }, "ru");
    expect(items.some((i) => i.kind === "messages")).toBe(false);
    expect(items.some((i) => i.kind === "homework")).toBe(true);
  });
});

describe("напоминания (cron)", () => {
  const HOUR = 60 * 60 * 1000;
  const NOW = Date.now();
  let soonHw = "";
  let liveId = "";

  it("домашка через 6 часов и эфир через 30 минут: напоминания создаются для тех, кто не сдал", async () => {
    const hw = await m.school.createHomework(CURATOR, { topicId: null, dueAt: new Date(NOW + 6 * HOUR), comment: null, taskCount: 5, studentIds: null });
    expect(hw.ok).toBe(true);
    if (hw.ok) soonHw = hw.id;
    await m.db.insert(m.schema.lives).values({
      id: "live-1",
      curatorId: CURATOR,
      title: "Разбор",
      startsAt: new Date(NOW + 30 * 60 * 1000),
      url: "https://meet.google.com/abc",
      createdAt: new Date(),
    });
    liveId = "live-1";

    const first = await m.school.sendReminders(NOW);
    expect(first.created).toBe(2);
    const rows = await m.db.select().from(m.schema.reminders);
    // Домашка: оба ученика куратора. Эфир: оба тоже.
    expect(rows.filter((r) => r.kind === "homework_24h" && r.refId === soonHw)).toHaveLength(2);
    expect(rows.filter((r) => r.kind === "live_1h" && r.refId === liveId)).toHaveLength(2);
    // Без почты письма не уходят — emailedAt пуст
    expect(rows.every((r) => r.emailedAt === null)).toBe(true);
  });

  it("повторный запуск cron не создаёт дубликатов", async () => {
    await m.school.sendReminders(NOW);
    const rows = await m.db.select().from(m.schema.reminders);
    expect(rows).toHaveLength(4);
  });

  it("ученик видит напоминание в центре уведомлений, открыв его — оно прочитано", async () => {
    const before = await m.school.listNotifications({ id: S1, role: "student", curatorId: CURATOR }, "ru");
    const reminder = before.find((i) => i.kind === "reminder" && i.reminderKind === "homework_24h");
    expect(reminder && reminder.kind === "reminder" && reminder.unread).toBe(true);

    await m.school.markRemindersRead(S1);
    const after = await m.school.listNotifications({ id: S1, role: "student", curatorId: CURATOR }, "ru");
    expect(after.filter((i) => i.kind === "reminder").every((i) => i.kind === "reminder" && !i.unread)).toBe(true);
  });

  it("сдал домашку — её напоминание из центра пропадает", async () => {
    const attemptId = await m.school.startHomework(S2, CURATOR, soonHw);
    expect(attemptId).toBeTruthy();
    await m.db.update(m.schema.attempts).set({ finishedAt: new Date() }).where(eq(m.schema.attempts.id, attemptId!));
    const items = await m.school.listNotifications({ id: S2, role: "student", curatorId: CURATOR }, "ru");
    expect(items.some((i) => i.kind === "reminder" && i.reminderKind === "homework_24h")).toBe(false);
  });
});
