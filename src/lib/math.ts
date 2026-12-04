import "server-only";
import katex from "katex";

/**
 * Формулы в тексте: $...$ (строчная) и $$...$$ (отдельной строкой).
 * Рендер KaTeX — только на сервере, в HTML уходит готовая разметка (без CDN и без JS в браузере).
 * Текст вне формул экранируется; ошибка в TeX не роняет страницу (строка выводится красным).
 */
const MATH_RE = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESC[c]);
}

/** strict: true — ошибка TeX бросает исключение (для тестов и проверки контента) */
export function mathToHtml(text: string, opts: { strict?: boolean } = {}): string {
  let out = "";
  let last = 0;
  for (const m of text.matchAll(MATH_RE)) {
    const index = m.index ?? 0;
    out += escapeHtml(text.slice(last, index));
    const display = m[1] !== undefined;
    const tex = (display ? m[1] : m[2]).trim();
    out += katex.renderToString(tex, { displayMode: display, throwOnError: opts.strict === true, errorColor: "var(--bad)", strict: "ignore" });
    last = index + m[0].length;
  }
  return out + escapeHtml(text.slice(last));
}

/** Есть ли в строке формула (для проверок и тестов). */
export function hasMath(text: string): boolean {
  return MATH_RE.test(text);
}
