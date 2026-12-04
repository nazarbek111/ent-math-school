import { describe, expect, it } from "vitest";
import {
  addMonthAlmaty,
  canApprove,
  canRefund,
  canReject,
  canUploadReceipt,
  PAYMENT_CODE_ALPHABET,
  paymentCodeFrom,
  receiptProblem,
  RECEIPT_MAX_BYTES,
  renewalStart,
  sniffReceipt,
} from "../src/lib/payment-rules";

const ALMATY = 5 * 60 * 60 * 1000;
/** Время по Алматы → мс UTC: год, месяц (1–12), день, час, минута */
const almaty = (y: number, m: number, d: number, h = 0, min = 0) => Date.UTC(y, m - 1, d, h, min) - ALMATY;

describe("код заказа DP-XXXXXX", () => {
  it("6 символов из алфавита без похожих (0, O, 1, I) и с префиксом DP-", () => {
    const bytes = new Uint8Array(6).map((_, i) => i * 41);
    const code = paymentCodeFrom(bytes);
    expect(code).toMatch(/^DP-[A-HJ-NP-Z2-9]{6}$/);
    expect(PAYMENT_CODE_ALPHABET).toHaveLength(32);
    expect(PAYMENT_CODE_ALPHABET).not.toMatch(/[01IO]/);
  });

  it("любые 6 байт дают код; разные байты — разные коды", () => {
    const a = paymentCodeFrom(new Uint8Array([1, 2, 3, 4, 5, 6]));
    const b = paymentCodeFrom(new Uint8Array([1, 2, 3, 4, 5, 7]));
    expect(a).not.toBe(b);
    expect(paymentCodeFrom(new Uint8Array([255, 255, 255, 255, 255, 255]))).toMatch(/^DP-[A-HJ-NP-Z2-9]{6}$/);
  });
});

describe("чек: тип по содержимому", () => {
  const head = (...bytes: number[]) => new Uint8Array([...bytes, ...new Array(16).fill(0)]).subarray(0, 16);

  it("jpg, png и pdf узнаются по сигнатуре", () => {
    expect(sniffReceipt(head(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(sniffReceipt(head(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(sniffReceipt(head(0x25, 0x50, 0x44, 0x46, 0x2d))).toBe("application/pdf");
  });

  it("исполняемый файл, HTML и текст с расширением .png не проходят", () => {
    expect(sniffReceipt(head(0x4d, 0x5a))).toBeNull(); // MZ — exe
    expect(sniffReceipt(new TextEncoder().encode("<html><script>alert(1)</script>").subarray(0, 16))).toBeNull();
    expect(sniffReceipt(head(0x89, 0x50, 0x4e, 0x47))).toBeNull(); // обрывок png без полной сигнатуры
  });

  it("пустой файл, больше 5 МБ и чужой тип — отдельные причины", () => {
    const ok = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    expect(receiptProblem(0, ok)).toBe("empty");
    expect(receiptProblem(RECEIPT_MAX_BYTES + 1, ok)).toBe("too_big");
    expect(receiptProblem(RECEIPT_MAX_BYTES, ok)).toBeNull(); // ровно 5 МБ — можно
    expect(receiptProblem(100, new Uint8Array([0x4d, 0x5a]))).toBe("type");
    expect(receiptProblem(100, ok)).toBeNull();
  });
});

describe("статусы оплаты", () => {
  it("чек можно загрузить до закрытия: ждём чек, на проверке, отклонён", () => {
    expect(canUploadReceipt("awaiting_receipt")).toBe(true);
    expect(canUploadReceipt("on_review")).toBe(true);
    expect(canUploadReceipt("rejected")).toBe(true);
    expect(canUploadReceipt("paid")).toBe(false);
    expect(canUploadReceipt("refunded")).toBe(false);
  });

  it("подтвердить и отклонить — только чек на проверке; возврат — только оплаченный", () => {
    expect(canApprove("on_review")).toBe(true);
    expect(canApprove("awaiting_receipt")).toBe(false);
    expect(canApprove("paid")).toBe(false); // повторное подтверждение не создаст вторую подписку
    expect(canReject("on_review")).toBe(true);
    expect(canReject("rejected")).toBe(false);
    expect(canRefund("paid")).toBe(true);
    expect(canRefund("refunded")).toBe(false);
    expect(canRefund("on_review")).toBe(false);
  });
});

describe("продление", () => {
  const NOW = almaty(2026, 12, 4, 11);

  it("без действующего тарифа период начинается сейчас", () => {
    expect(renewalStart(NOW, null)).toBe(NOW);
  });

  it("действующий тариф не кончился — новый период начинается в день окончания", () => {
    const end = almaty(2026, 12, 20, 23, 59);
    expect(renewalStart(NOW, end)).toBe(end);
  });

  it("тариф уже закончился — начинаем сейчас, а не в прошлом", () => {
    expect(renewalStart(NOW, NOW - 1000)).toBe(NOW);
  });
});

describe("месяц по календарю Алматы", () => {
  it("тот же день следующего месяца, то же время по Алматы", () => {
    expect(addMonthAlmaty(almaty(2026, 12, 4, 11, 30))).toBe(almaty(2027, 1, 4, 11, 30));
  });

  it("31 января → 28 февраля (последний день короткого месяца)", () => {
    expect(addMonthAlmaty(almaty(2027, 1, 31, 9))).toBe(almaty(2027, 2, 28, 9));
  });

  it("високосный февраль: 31 января → 29 февраля 2028", () => {
    expect(addMonthAlmaty(almaty(2028, 1, 31))).toBe(almaty(2028, 2, 29));
  });

  it("граница суток считаем по Алматы, а не по UTC", () => {
    // 23:30 по Алматы — в UTC это ещё 18:30 того же дня; месяц всё равно +1 по Алматы
    expect(addMonthAlmaty(almaty(2026, 12, 31, 23, 30))).toBe(almaty(2027, 1, 31, 23, 30));
  });
});

describe("срок возврата по оферте (только показ, не блокировка)", () => {
  const ALMATY_NOON = (key: string) => Date.parse(`${key}T12:00:00+05:00`);

  it("отсчёт от загрузки чека по календарю Алматы", async () => {
    const { daysSincePayment, REFUND_OFFER_DAYS } = await import("../src/lib/payment-rules");
    expect(REFUND_OFFER_DAYS).toBe(7);
    // чек поздно вечером 4 декабря, админ смотрит в 00:30 5 декабря по Алматы — прошёл один день
    expect(daysSincePayment(Date.parse("2026-12-04T23:00:00+05:00"), Date.parse("2026-12-05T00:30:00+05:00"))).toBe(1);
    expect(daysSincePayment(ALMATY_NOON("2026-12-01"), ALMATY_NOON("2026-12-08"))).toBe(7);
    expect(daysSincePayment(ALMATY_NOON("2026-12-01"), ALMATY_NOON("2026-12-09"))).toBe(8);
  });

  it("не отрицательно: чек «из будущего» даёт 0", async () => {
    const { daysSincePayment } = await import("../src/lib/payment-rules");
    expect(daysSincePayment(ALMATY_NOON("2026-12-05"), ALMATY_NOON("2026-12-04"))).toBe(0);
  });
});
