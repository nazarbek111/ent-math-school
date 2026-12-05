import { freshSchemaDb } from "./support/schema-template";
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addMonthAlmaty } from "../src/lib/payment-rules";

vi.mock("server-only", () => ({}));

const STU = "d1000000-0000-4000-8000-000000000001"; // ученик, оплачивает Pro и продлевает
const STU2 = "d1000000-0000-4000-8000-000000000002"; // ученик, оплачивает Starter, получает отказ и возврат
const OTHER = "d1000000-0000-4000-8000-000000000003"; // чужой ученик
const CUR = "d1000000-0000-4000-8000-000000000004";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9, 9]);
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 1, 2, 3]);
const EXE = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0, 0, 0, 0]);

type Mods = {
  pay: typeof import("../src/lib/payments");
  subs: typeof import("../src/lib/subscriptions");
  school: typeof import("../src/lib/school");
  auth: typeof import("../src/lib/auth");
  db: typeof import("../src/lib/db").db;
  schema: typeof import("../src/lib/db").schema;
};
let m: Mods;
let receiptsDir = "";
const mailSent: { to: string; text: string }[] = [];
const NOW = Date.now();

beforeAll(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ent-pay-"));
  receiptsDir = path.join(dir, "receipts");
  process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
  process.env.KASPI_PHONE = "+77011234567";
  process.env.RECEIPTS_DIR = receiptsDir;
  process.env.RESEND_API_KEY = "re_test_0123456789abcdef";
  process.env.RESEND_FROM = "noreply@example.test";
  process.env.APP_URL = "https://ent.example.test";
  freshSchemaDb(process.env.DATABASE_URL.replace(/^file:/, ""));
  const { db, schema } = await import("../src/lib/db");
  m = {
    pay: await import("../src/lib/payments"),
    subs: await import("../src/lib/subscriptions"),
    school: await import("../src/lib/school"),
    auth: await import("../src/lib/auth"),
    db,
    schema,
  };
  await db.insert(schema.users).values([
    { id: CUR, createdAt: new Date(NOW), name: "Куратор", role: "curator", curatorCode: "PAY-CURAT" },
    { id: STU, createdAt: new Date(NOW), name: "Оплата Про", email: "pay-pro@example.test", role: "student", emailVerifiedAt: new Date(NOW) },
    { id: STU2, createdAt: new Date(NOW), name: "Оплата Старт", email: "pay-start@example.test", role: "student" },
    { id: OTHER, createdAt: new Date(NOW), name: "Чужой", role: "student" },
  ]);
});

beforeEach(() => {
  mailSent.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      if (String(url).includes("api.resend.com")) {
        const body = JSON.parse(String(init.body ?? "{}"));
        mailSent.push({ to: body.to[0], text: body.text });
        return new Response(JSON.stringify({ id: "mail-1" }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    }),
  );
});

function fileCount(): number {
  return existsSync(receiptsDir) ? readdirSync(receiptsDir).length : 0;
}

describe("оплата переводом на Kaspi: от номера до подтверждения", () => {
  let firstPaymentId = "";
  let firstEnd = 0;

  it("без согласия с офертой номер не выдаётся", async () => {
    const r = await m.pay.createPayment(STU, "pro", false, NOW);
    expect(r).toEqual({ ok: false, error: "consent" });
  });

  it("заказ получает уникальный код DP-XXXXXX, статус «ждём чек», сумму тарифа", async () => {
    const r = await m.pay.createPayment(STU, "pro", true, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payment.code).toMatch(/^DP-[A-HJ-NP-Z2-9]{6}$/);
    expect(r.payment.status).toBe("awaiting_receipt");
    expect(r.payment.amountKzt).toBe(12990);
    firstPaymentId = r.payment.id;
  });

  it("VIP (мини-группа с учителем) онлайн не продаётся — только по заявке", async () => {
    expect(await m.pay.createPayment(STU, "vip", true, NOW)).toEqual({ ok: false, error: "lead_only" });
  });

  it("повторное нажатие «Оплатить» на тот же тариф возвращает тот же заказ", async () => {
    const again = await m.pay.createPayment(STU, "pro", true, NOW + 1000);
    expect(again.ok && again.payment.id).toBe(firstPaymentId);
  });

  it("чужой ученик не видит и не загружает чужой заказ", async () => {
    expect(await m.pay.paymentFor(OTHER, firstPaymentId)).toBeNull();
    expect(await m.pay.uploadReceipt(OTHER, firstPaymentId, PNG, NOW)).toEqual({ ok: false, error: "not_found" });
  });

  it("файл, который не картинка и не pdf, отклоняется до записи на диск", async () => {
    const before = fileCount();
    expect(await m.pay.uploadReceipt(STU, firstPaymentId, EXE, NOW)).toEqual({ ok: false, error: "type" });
    expect(fileCount()).toBe(before);
  });

  it("настоящий PNG принимается: статус «на проверке», файл лежит вне public со случайным именем", async () => {
    expect(await m.pay.uploadReceipt(STU, firstPaymentId, PNG, NOW)).toEqual({ ok: true });
    const row = await m.pay.paymentFor(STU, firstPaymentId);
    expect(row?.status).toBe("on_review");
    expect(row?.receiptPath).toMatch(/^[a-f0-9]{32}\.png$/);
    expect(row?.receiptMime).toBe("image/png");
    expect(existsSync(path.join(receiptsDir, row!.receiptPath!))).toBe(true);
    expect(receiptsDir.includes("public")).toBe(false);
  });

  it("админ читает чек; на диске нет исходного имени и нет публичной папки", async () => {
    const r = await m.pay.readReceipt(firstPaymentId);
    expect(r?.mime).toBe("image/png");
    expect(Array.from(r!.bytes.subarray(0, 8))).toEqual(Array.from(PNG.subarray(0, 8)));
  });

  it("подтверждение включает тариф на месяц и шлёт письмо с кодом", async () => {
    const r = await m.pay.approvePayment(firstPaymentId, NOW);
    expect(r).toEqual({ ok: true });
    const row = await m.pay.paymentFor(STU, firstPaymentId);
    expect(row?.status).toBe("paid");
    expect(row?.subscriptionId).toBeTruthy();
    const sub = await m.subs.activeSubscriptionOf(STU, NOW);
    expect(sub?.plan).toBe("pro");
    expect(sub?.source).toBe("payment");
    expect(sub?.startsAt.getTime()).toBe(NOW);
    expect(sub?.endsAt.getTime()).toBe(addMonthAlmaty(NOW));
    firstEnd = sub!.endsAt.getTime();
    expect(await m.subs.getTier(STU, NOW)).toBe("pro");
    expect(mailSent.map((x) => x.to)).toEqual(["pay-pro@example.test"]);
    expect(mailSent[0]!.text).toContain(row!.code);
  });

  it("повторное подтверждение не создаёт вторую подписку", async () => {
    expect(await m.pay.approvePayment(firstPaymentId, NOW)).toEqual({ ok: false, error: "state" });
    const rows = await m.db.select().from(m.schema.subscriptions).where(eq(m.schema.subscriptions.userId, STU));
    expect(rows.filter((r) => r.source === "payment")).toHaveLength(1);
  });

  it("повторная оплата продлевает: новый период начинается в конце текущего", async () => {
    const r = await m.pay.createPayment(STU, "pro", true, NOW + 60_000);
    expect(r.ok && r.payment.id).not.toBe(firstPaymentId); // оплаченный заказ больше не переиспользуем
    if (!r.ok) return;
    expect(await m.pay.uploadReceipt(STU, r.payment.id, JPG, NOW + 60_000)).toEqual({ ok: true });
    expect(await m.pay.approvePayment(r.payment.id, NOW + 60_000)).toEqual({ ok: true });
    const renewal = await m.db.select().from(m.schema.subscriptions).where(eq(m.schema.subscriptions.id, (await m.pay.paymentFor(STU, r.payment.id))!.subscriptionId!));
    expect(renewal[0]!.startsAt.getTime()).toBe(firstEnd);
    expect(renewal[0]!.endsAt.getTime()).toBe(addMonthAlmaty(firstEnd));
    expect(await m.subs.getTier(STU, NOW + 60_000)).toBe("pro");
    // Возврат продления не трогает уже оплаченный период
    expect(await m.pay.refundPayment(r.payment.id, NOW + 120_000)).toEqual({ ok: true });
    expect(await m.subs.getTier(STU, NOW + 120_000)).toBe("pro");
    const left = await m.pay.paymentFor(STU, r.payment.id);
    expect(left?.status).toBe("refunded");
    expect(left?.refundedAt).toBeTruthy();
  });

  it("отказ без причины не принимается; с причиной — статус «отклонено», ученик видит уведомление", async () => {
    const r = await m.pay.createPayment(STU2, "starter", true, NOW);
    if (!r.ok) throw new Error("заказ не создан");
    await m.pay.uploadReceipt(STU2, r.payment.id, PDF, NOW);
    expect(await m.pay.rejectPayment(r.payment.id, "   ", NOW)).toEqual({ ok: false, error: "reason" });
    expect(await m.pay.rejectPayment(r.payment.id, "не видно сумму", NOW)).toEqual({ ok: true });
    const row = await m.pay.paymentFor(STU2, r.payment.id);
    expect(row?.status).toBe("rejected");
    expect(row?.rejectReason).toBe("не видно сумму");
    const unseen = await m.pay.unseenPaymentDecisions(STU2);
    expect(unseen.map((p) => p.id)).toContain(r.payment.id);
    const notes = await m.school.listNotifications({ id: STU2, role: "student", curatorId: null }, "ru");
    expect(notes.some((n) => n.kind === "payment" && n.status === "rejected" && n.reason === "не видно сумму")).toBe(true);
  });

  it("после отказа можно загрузить другой чек, и заказ снова на проверке", async () => {
    const [p] = await m.pay.recentPaymentsOf(STU2, 1);
    expect(await m.pay.uploadReceipt(STU2, p!.id, PNG, NOW + 1000)).toEqual({ ok: true });
    expect((await m.pay.paymentFor(STU2, p!.id))?.status).toBe("on_review");
  });

  it("подтверждение после отказа: ученик, уже видевший отказ, снова видит решение", async () => {
    const [p] = await m.pay.recentPaymentsOf(STU2, 1);
    // Отказ был показан в центре уведомлений (точка погашена)...
    await m.pay.markPaymentDecisionsSeen(STU2, NOW + 1500);
    expect(await m.pay.unseenPaymentDecisions(STU2)).toEqual([]);
    // ...а теперь подтверждён тот же заказ: решение должно снова стать непрочитанным
    expect(await m.pay.approvePayment(p!.id, NOW + 1600)).toEqual({ ok: true });
    expect((await m.pay.unseenPaymentDecisions(STU2)).map((x) => x.status)).toEqual(["paid"]);
    await m.pay.markPaymentDecisionsSeen(STU2, NOW + 1700);
  });

  it("возврат подтверждённой оплаты: тариф закрывается сразу, второй возврат невозможен", async () => {
    const [p] = await m.pay.recentPaymentsOf(STU2, 1);
    expect((await m.pay.paymentFor(STU2, p!.id))?.status).toBe("paid");
    expect(await m.subs.getTier(STU2, NOW + 2000)).toBe("starter");
    expect(await m.pay.refundPayment(p!.id, NOW + 3000)).toEqual({ ok: true });
    expect(await m.subs.getTier(STU2, NOW + 3000)).toBe("free");
    // Прогресс и аккаунт не трогаем: пользователь на месте
    const u = await m.db.select().from(m.schema.users).where(eq(m.schema.users.id, STU2));
    expect(u).toHaveLength(1);
    // Повторный возврат невозможен
    expect(await m.pay.refundPayment(p!.id, NOW + 4000)).toEqual({ ok: false, error: "state" });
  });

  it("решения видны в центре уведомлений один раз: после просмотра точка гаснет", async () => {
    expect((await m.pay.unseenPaymentDecisions(STU2)).length).toBeGreaterThan(0);
    await m.pay.markPaymentDecisionsSeen(STU2, NOW + 5000);
    expect(await m.pay.unseenPaymentDecisions(STU2)).toEqual([]);
  });

  it("удаление аккаунта стирает чеки с диска и заказы", async () => {
    const r = await m.pay.createPayment(OTHER, "starter", true, NOW);
    if (!r.ok) throw new Error("заказ не создан");
    await m.pay.uploadReceipt(OTHER, r.payment.id, JPG, NOW);
    const file = (await m.pay.paymentFor(OTHER, r.payment.id))!.receiptPath!;
    expect(existsSync(path.join(receiptsDir, file))).toBe(true);
    await m.auth.deleteUserData(OTHER);
    expect(existsSync(path.join(receiptsDir, file))).toBe(false);
    expect(await m.pay.recentPaymentsOf(OTHER, 5)).toEqual([]);
  });
});

describe("почта: письмо о подтверждении уходит только при настроенном Resend", () => {
  it("без адреса email письма нет, решение всё равно сохраняется", async () => {
    const r = await m.pay.createPayment(STU2, "starter", true, NOW);
    if (!r.ok) throw new Error("заказ не создан");
    await m.db.update(m.schema.users).set({ email: null }).where(eq(m.schema.users.id, STU2));
    await m.pay.uploadReceipt(STU2, r.payment.id, PNG, NOW);
    mailSent.length = 0;
    expect(await m.pay.approvePayment(r.payment.id, NOW)).toEqual({ ok: true });
    expect(mailSent).toEqual([]);
    expect((await m.pay.paymentFor(STU2, r.payment.id))?.status).toBe("paid");
  });
});
