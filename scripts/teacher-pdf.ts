/**
 * docs/teacher-review.md → docs/teacher-review.pdf (A4, для печати).
 * Запуск: npm run docs:teacher
 *
 * - формулы $…$ рендерятся KaTeX (как на сайте), шрифты KaTeX берутся из node_modules;
 * - каждая карточка (### …) — отдельный блок, который не разрывается между страницами;
 * - печать — Chromium из Playwright (тот же, что у e2e-тестов).
 * Сам markdown генерирует scripts/generators/teacher_doc.py; этот скрипт только печатает его.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import katex from "katex";
import { marked } from "marked";
import { chromium } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const KATEX_CSS = path.join(ROOT, "node_modules", "katex", "dist", "katex.min.css");

const CSS = `
@page { size: A4; margin: 16mm 14mm 18mm 14mm; }
* { box-sizing: border-box; }
body { font-family: Arial, "Helvetica Neue", sans-serif; font-size: 11.5pt; line-height: 1.45; color: #000; margin: 0; }
h1 { font-size: 22pt; margin: 0 0 10pt; }
h2 { font-size: 17pt; margin: 18pt 0 8pt; break-after: avoid; }
h2.part { break-before: page; }
h3 { font-size: 14pt; margin: 0 0 6pt; break-after: avoid; }
p, li { margin: 4pt 0; }
ul, ol { padding-left: 22pt; margin: 4pt 0; }
code { font-family: "Menlo", "Courier New", monospace; font-size: 10.5pt; }
table { border-collapse: collapse; width: 100%; margin: 6pt 0; font-size: 11.5pt; }
th, td { border: 1px solid #555; padding: 3pt 6pt; text-align: left; vertical-align: top; }
hr { border: 0; border-top: 1px solid #999; margin: 10pt 0; }
.card { break-inside: avoid; page-break-inside: avoid; border: 1px solid #888; border-radius: 4pt; padding: 8pt 10pt; margin: 0 0 12pt; }
.card p, .card li { font-size: 11.5pt; }
.katex { font-size: 1.05em; }
.katex-display { margin: 0.3em 0; }
`;

/** Формулы выносим до разбора markdown: иначе marked съест `_`, `*` и `\\` внутри TeX. */
function extractMath(md: string): { text: string; store: string[] } {
  const store: string[] = [];
  const text = md.replace(/\$([^$\n]+)\$/g, (_, tex: string) => {
    store.push(tex);
    return `MATHX${store.length - 1}X`;
  });
  return { text, store };
}

function renderMath(html: string, store: string[]): string {
  return html.replace(/MATHX(\d+)X/g, (_, i: string) =>
    katex.renderToString(store[Number(i)]!, { throwOnError: false, displayMode: false, output: "html" }),
  );
}

/** h3 начинает карточку; h2 — раздел. Каждая карточка оборачивается в блок без разрывов. */
function wrapCards(html: string): string {
  const pieces = html.split(/(?=<h[23][\s>])/);
  return pieces
    .map((p) => {
      if (p.startsWith("<h3")) return `<section class="card">${p}</section>`;
      // разделы с номером (1., 2., 3.) начинаем с новой страницы; инструкция идёт сплошным текстом
      return p.replace(/^<h2>(?=\d)/, '<h2 class="part">');
    })
    .join("\n");
}

/** HTML для печати: markdown → карточки → KaTeX. Экспортируется для проверок. */
export async function buildHtml(md: string): Promise<{ html: string; formulas: number; cards: number }> {
  const { text, store } = extractMath(md);
  const body = renderMath(wrapCards(await marked.parse(text, { async: true, gfm: true })), store);
  const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<link rel="stylesheet" href="file://${KATEX_CSS}">
<style>${CSS}</style></head><body>${body}</body></html>`;
  return { html, formulas: store.length, cards: (body.match(/class="card"/g) ?? []).length };
}

/** Документы для печати: исходный markdown → PDF. */
const JOBS = [
  { src: path.join(ROOT, "docs", "teacher-review.md"), out: path.join(ROOT, "docs", "teacher-review.pdf"), name: "teacher-review" },
  { src: path.join(ROOT, "docs", "translator-review.md"), out: path.join(ROOT, "docs", "translator-review.pdf"), name: "translator-review" },
];

async function printPdf(browser: Awaited<ReturnType<typeof chromium.launch>>, job: (typeof JOBS)[number]) {
  const { html, formulas, cards } = await buildHtml(readFileSync(job.src, "utf8"));
  // Chromium открывает файл с диска: так подтягиваются шрифты KaTeX из node_modules
  const tmp = mkdtempSync(path.join(os.tmpdir(), "teacher-pdf-"));
  const htmlPath = path.join(tmp, `${job.name}.html`);
  writeFileSync(htmlPath, html, "utf8");
  try {
    const page = await browser.newPage();
    await page.goto(`file://${htmlPath}`, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({
      path: job.out,
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate:
        '<div style="width:100%;font-size:9px;text-align:center;font-family:Arial"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
      margin: { top: "16mm", right: "14mm", bottom: "18mm", left: "14mm" },
    });
    await page.close();
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`docs/${job.name}.pdf: формул ${formulas}, карточек ${cards}`);
}

async function main() {
  const browser = await chromium.launch();
  try {
    for (const job of JOBS) await printPdf(browser, job);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
