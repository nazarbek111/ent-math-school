import { describe, expect, it } from "vitest";
import { clientKey } from "../src/lib/client-ip";

const h = (map: Record<string, string>) => ({ get: (n: string) => map[n.toLowerCase()] ?? null });

describe("clientKey (ключ IP для лимита входа в админку)", () => {
  it("без TRUST_PROXY заголовки игнорируются — всегда direct", () => {
    expect(clientKey(h({ "x-forwarded-for": "1.2.3.4" }), false)).toBe("direct");
    expect(clientKey(h({}), false)).toBe("direct");
  });

  it("с TRUST_PROXY берётся первый адрес из X-Forwarded-For", () => {
    expect(clientKey(h({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }), true)).toBe("1.2.3.4");
  });

  it("с TRUST_PROXY без X-Forwarded-For — X-Real-IP", () => {
    expect(clientKey(h({ "x-real-ip": "5.6.7.8" }), true)).toBe("5.6.7.8");
  });

  it("с TRUST_PROXY без заголовков — direct", () => {
    expect(clientKey(h({}), true)).toBe("direct");
  });

  it("длинное значение обрезается", () => {
    expect(clientKey(h({ "x-forwarded-for": "a".repeat(200) }), true)).toHaveLength(64);
  });
});
