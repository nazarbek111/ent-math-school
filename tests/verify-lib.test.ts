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
