/**
 * Ищет захардкоженный текст в .tsx вне i18n: кириллица/казахские буквы в тексте JSX и в атрибутах
 * (placeholder, title, aria-label), которые не проходят через t(...).
 * Исключения — по назначению: витрина (тексты в объекте по языкам), политика, админка (только на русском,
 * для автора контента), комментарии и строки, которые уже берут текст из словаря.
 * Запуск: npm run check:i18n. Падает, если найдено хоть одно нарушение вне исключений.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "src");
/** Файлы и папки, где тексты намеренно не через t(): см. комментарий выше */
const EXEMPT = [
  "components/school-landing.tsx", // витрина: тексты в объекте по языкам
  "app/privacy", // политика: тексты в объекте по языкам
  "app/terms", // оферта (черновик для юриста): тексты в объекте по языкам
  "app/admin", // админка: только на русском, для автора контента
  "app/admin-actions.ts",
  "components/admin-forms.tsx",
  "lib/i18n.ts", // словарь
  "app/global-error.tsx", // запасной экран корня: вне провайдеров, оба языка прямо в тексте
];
const CYRILLIC = /[А-Яа-яЁёӘәІіҢңҒғҮүҰұҚқӨөҺһ]/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".tsx")) out.push(p);
  }
  return out;
}

const violations: string[] = [];
for (const file of walk(ROOT)) {
  const rel = path.relative(ROOT, file);
  if (EXEMPT.some((e) => rel === e || rel.startsWith(e + path.sep) || rel.startsWith(e + "/"))) continue;
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    const code = line.trim();
    if (!CYRILLIC.test(code)) return;
    if (code.startsWith("//") || code.startsWith("*") || code.startsWith("/*") || code.startsWith("{/*")) return;
    if (code.includes("t(") || code.includes("pick(")) return;
    // Текст между тегами или строковый атрибут с кириллицей
    const jsxText = />\s*[^<>{}=]*[А-Яа-яЁё][^<>{}=]*</.test(code);
    const attr = /(placeholder|title|aria-label|alt)="[^"]*[А-Яа-яЁё][^"]*"/.test(code);
    if (jsxText || attr) violations.push(`${rel}:${i + 1}: ${code.slice(0, 120)}`);
  });
}

if (violations.length) {
  console.error(`Захардкоженный текст вне i18n (${violations.length}):\n  ${violations.join("\n  ")}`);
  process.exit(1);
}
console.log("Захардкоженного текста вне i18n нет (исключения: витрина, политика, админка).");
