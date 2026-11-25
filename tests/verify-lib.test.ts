import { describe, expect, it } from "vitest";
import { evalExpr, parseOption, verifyNumericAnswer } from "../scripts/verify-lib";

describe("evalExpr", () => {
  it("соблюдает приоритет и скобки", () => {
    expect(evalExpr("2+3*4")).toBe(14);
    expect(evalExpr("(2+3)*4")).toBe(20);
    expect(evalExpr("(5+7)/(3-2)")).toBe(12);
  });
  it("степень правоассоциативна и работает с унарным минусом", () => {
    expect(evalExpr("2^3^2")).toBe(512);
    expect(evalExpr("-2^2")).toBe(-4);
    expect(evalExpr("(-2)^2")).toBe(4);
  });
  it("функции и константы", () => {
    expect(evalExpr("sqrt(16)+abs(-3)")).toBe(7);
    expect(evalExpr("2*pi")).toBeCloseTo(2 * Math.PI, 12);
  });
  it("падает на неизвестном имени, мусоре и незакрытой скобке", () => {
    expect(() => evalExpr("foo+1")).toThrow();
    expect(() => evalExpr("1+")).toThrow();
    expect(() => evalExpr("(1+2")).toThrow();
    expect(() => evalExpr("1+2)")).toThrow();
    expect(() => evalExpr("1;2")).toThrow();
    expect(() => evalExpr("sqrt 4")).toThrow();
  });
});

describe("parseOption", () => {
  it("понимает знак минуса U+2212, запятую и дроби", () => {
    expect(parseOption("−2")).toBe(-2);
    expect(parseOption("2,5")).toBe(2.5);
    expect(parseOption("3/4")).toBe(0.75);
    expect(parseOption("x = 3")).toBeNull();
    expect(parseOption("√2/2")).toBeCloseTo(Math.SQRT1_2, 12);
  });
});

describe("verifyNumericAnswer", () => {
  it("совпадение и расхождение", () => {
    expect(verifyNumericAnswer("(5+7)/(3-2)", "12").ok).toBe(true);
    const bad = verifyNumericAnswer("(5-7)/(3-2)", "12");
    expect(bad.ok).toBe(false);
  });
  it("нечисловой верный вариант — ошибка", () => {
    expect(verifyNumericAnswer("1+1", "два").ok).toBe(false);
  });
});

describe("isBareNumber: голое число в verify.expr — ошибка", () => {
  it("числа ловятся", async () => {
    const { isBareNumber } = await import("../scripts/verify-lib");
    expect(isBareNumber("6")).toBe(true);
    expect(isBareNumber(" -2,5 ")).toBe(true);
  });
  it("выражения — нет", async () => {
    const { isBareNumber } = await import("../scripts/verify-lib");
    expect(isBareNumber("(30/2-3)/2")).toBe(false);
    expect(isBareNumber("6^2+1")).toBe(false);
    expect(isBareNumber("3/6")).toBe(false);
  });
});
