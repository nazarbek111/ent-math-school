import { describe, expect, it, vi } from "vitest";
import { loadContent } from "../scripts/load-content";
import formulasJson from "../content/formulas.json";
import lessonsJson from "../content/lessons.json";
import { lessonsSchema, glossarySchema } from "@/lib/content-schema";

vi.mock("server-only", () => ({}));
const { mathToHtml, hasMath, escapeHtml } = await import("@/lib/math");

describe("формулы (KaTeX, рендер на сервере)", () => {
  it("текст без формул экранируется и не превращается в разметку", () => {
    expect(mathToHtml("<b>x</b> & 5")).toBe("&lt;b&gt;x&lt;/b&gt; &amp; 5");
    expect(escapeHtml(`"'`)).toBe("&quot;&#39;");
    expect(hasMath("без формул")).toBe(false);
  });

  it("$...$ и $$...$$ превращаются в KaTeX, вокруг остаётся обычный текст", () => {
    const html = mathToHtml("Решите $x^2 = 4$ и $$\\frac{a}{b}$$ .");
    expect(html.startsWith("Решите <span class=\"katex\">")).toBe(true);
    expect(html).toContain("katex-display");
    expect(html.endsWith(" .")).toBe(true);
  });

  it("ошибка в TeX не роняет вывод (режим по умолчанию), а в строгом режиме бросает", () => {
    expect(() => mathToHtml("$\\frac{$")).not.toThrow();
    expect(() => mathToHtml("$\\frac{$", { strict: true })).toThrow();
  });

  it("ни одна формула в контенте не падает при рендере", () => {
    const failures: string[] = [];
    const check = (where: string, s: string | undefined) => {
      if (!s || !hasMath(s)) return;
      try {
        mathToHtml(s, { strict: true });
      } catch (e) {
        failures.push(`${where}: ${(e as Error).message.slice(0, 120)} — «${s.slice(0, 80)}»`);
      }
    };
    for (const f of loadContent()) {
      for (const q of f.questions) {
        for (const bi of [q.prompt, q.explanation, ...q.options]) {
          check(q.id, bi.ru);
          check(q.id, bi.kz);
        }
        for (const p of q.pairs ?? []) for (const s of [p.left, p.right]) check(q.id, s.ru);
        for (const d of q.distractors) check(q.id, d.ru);
        for (const s of q.steps ?? []) {
          check(q.id, s.ru);
          check(q.id, s.kz);
        }
      }
      for (const c of f.contexts) check(c.id, c.stimulusRu);
    }
    const glossary = glossarySchema.parse(formulasJson);
    for (const term of glossary.terms) {
      check(term.id, term.defRu);
      check(term.id, term.defKz);
    }
    const lessons = lessonsSchema.parse(lessonsJson);
    for (const l of lessons.lessons) {
      for (const b of [...l.theory, ...l.mistakes]) {
        check(l.topic, b.ru);
        check(l.topic, b.kz);
      }
      for (const ex of l.examples) {
        for (const b of [ex.problem, ex.answer, ...ex.steps]) {
          check(l.topic, b.ru);
          check(l.topic, b.kz);
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
