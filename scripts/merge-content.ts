/**
 * Слияние контента двух веток (одноразовый инструмент слияния stage7 → main, оставлен для истории и повтора).
 *
 * Что берём:
 *  - ответственная ветка (theirs): вся структура задачи/термина, тексты (в т.ч. $…$), разборы, рисунки, новые задачи, темы;
 *  - ветка main: trap у вариантов; поля, которые менялись только в main (например, ситуация и пример у формул, проверки).
 * Что нельзя: поле, которое обе ветки поменяли по-разному, — ошибка (остановка, отчёт).
 * Варианты сопоставляются по порядку и проверяются: то же число, тот же текст (каноническая форма), та же верность.
 * Ни один id из базы или main не пропадает.
 *
 * Запуск: npx tsx scripts/merge-content.ts <base.json> <main.json> <theirs.json> <out.json> <questions|terms>
 */
import { readFileSync, writeFileSync } from "node:fs";

type Obj = Record<string, unknown>;
type Opt = Obj & { ru: string; correct?: boolean; trap?: string };
type Item = Obj & { id: string; options?: Opt[] };

/** Каноническая форма текста варианта: значащие символы без LaTeX-разметки и Unicode-записи (степени, √, π…). */
export function canon(s: string): string {
  let t = String(s ?? "").normalize("NFC").replace(/\$/g, "");
  const SUP: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-" };
  const SUB: Record<string, string> = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };
  const UNI: Record<string, string> = { "−": "-", "–": "-", "—": "-", "√": "sqrt", "π": "pi", "±": "pm", "∞": "infty", "∪": "cup", "∩": "cap", "∈": "in", "·": "cdot", "⋅": "cdot", "×": "cdot" };
  t = t.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/g, (c) => SUP[c]).replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (c) => SUB[c]);
  t = t.replace(/[−–—√π±∞∪∩∈·⋅×]/g, (c) => UNI[c]);
  t = t.replace(/\\(cdot|times|operatorname|mathrm|text|left|right|sqrt|pm|pi|infty|cup|cap|in|frac|circ|,|;|!)/g, " $1 ");
  t = t.replace(/[{}()[\]^_\\\s,;.%]/g, "");
  t = t.replace(/cdot|times|operatorname|mathrm|text|left|right|circ/gi, "").replace(/frac/gi, "/");
  return t.toLowerCase();
}

const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function byId(list: Item[], label: string): Map<string, Item> {
  const m = new Map<string, Item>();
  for (const it of list) {
    if (m.has(it.id)) throw new Error(`${label}: повторный id ${it.id}`);
    m.set(it.id, it);
  }
  return m;
}

function mergeOptions(base: Item | undefined, main: Item, theirs: Item, errors: string[]): Opt[] {
  const mo = main.options ?? [];
  const to = theirs.options ?? [];
  if (mo.length !== to.length) {
    errors.push(`${theirs.id}: число вариантов ${mo.length} (main) и ${to.length} (ветка)`);
    return to;
  }
  return to.map((t, i) => {
    const m = mo[i];
    if (canon(m.ru) !== canon(t.ru)) errors.push(`${theirs.id}#${i}: текст "${m.ru}" и "${t.ru}"`);
    if (!!m.correct !== !!t.correct) errors.push(`${theirs.id}#${i}: верность расходится`);
    const out: Opt = { ...t };
    if (m.trap !== undefined) out.trap = m.trap;
    return out;
  });
}

export interface MergeReport {
  kept: number;
  fromMainFields: Record<string, number>;
  trapsMain: number;
  trapsResult: number;
  added: string[];
  lost: string[];
  conflicts: string[];
}

export function merge(base: Obj, main: Obj, theirs: Obj, kind: "questions" | "terms"): { result: Obj; report: MergeReport } {
  const key = kind;
  const bList = ((base[key] as Item[]) ?? []);
  const mList = ((main[key] as Item[]) ?? []);
  const tList = ((theirs[key] as Item[]) ?? []);
  const B = byId(bList, "база"), M = byId(mList, "main"), T = byId(tList, "ветка");
  const errors: string[] = [];
  const fromMainFields: Record<string, number> = {};

  // верхний уровень (тема, предмет, заметка): то же правило, что для полей задач
  const result: Obj = {};
  const topKeys = new Set([...Object.keys(base), ...Object.keys(main), ...Object.keys(theirs)]);
  for (const k of topKeys) {
    if (k === key) continue;
    const mc = !eq(main[k], base[k]), tc = !eq(theirs[k], base[k]);
    if (mc && tc && !eq(main[k], theirs[k])) errors.push(`верхний уровень ${k}: изменено в обеих ветках`);
    result[k] = mc && !tc ? main[k] : theirs[k];
    if (mc && !tc) fromMainFields[`верх.${k}`] = (fromMainFields[`верх.${k}`] ?? 0) + 1;
  }

  const out: Item[] = [];
  const added: string[] = [];
  for (const t of tList) {
    const b = B.get(t.id), m = M.get(t.id);
    if (!m) {
      // задача только в ветке (новые): берём как есть, ловушки — отдельной разметкой
      out.push(t);
      if (!b) added.push(t.id);
      continue;
    }
    const res: Item = { ...t };
    const fields = new Set([...Object.keys(m), ...Object.keys(t)]);
    for (const f of fields) {
      if (f === "options" || f === "id") continue;
      const mc = !eq(m[f], b?.[f]), tc = !eq(t[f], b?.[f]);
      if (mc && tc && !eq(m[f], t[f])) {
        errors.push(`${t.id}.${f}: изменено в обеих ветках по-разному`);
        continue;
      }
      if (mc && !tc) {
        res[f] = m[f];
        fromMainFields[f] = (fromMainFields[f] ?? 0) + 1;
      }
    }
    if (t.options || m.options) res.options = mergeOptions(b, m, t, errors);
    out.push(res);
  }

  const lost = [...B.keys(), ...M.keys()].filter((id) => !T.has(id));
  const uniqLost = [...new Set(lost)];
  if (uniqLost.length) errors.push(`потеряны ${uniqLost.length}: ${uniqLost.slice(0, 10).join(", ")}`);

  const traps = (items: Item[]) => items.reduce((s, it) => s + (it.options ?? []).filter((o) => o.trap).length, 0);
  result[key] = out;
  const report: MergeReport = {
    kept: out.length,
    fromMainFields,
    trapsMain: traps(mList),
    trapsResult: traps(out),
    added,
    lost: uniqLost,
    conflicts: errors,
  };
  return { result, report };
}

function main() {
  const [basePath, mainPath, theirsPath, outPath, kind] = process.argv.slice(2);
  if (!basePath || !mainPath || !theirsPath || !outPath || (kind !== "questions" && kind !== "terms")) {
    console.error("usage: merge-content.ts <base> <main> <theirs> <out> <questions|terms>");
    process.exit(2);
  }
  const read = (p: string) => JSON.parse(readFileSync(p, "utf8")) as Obj;
  const { result, report } = merge(read(basePath), read(mainPath), read(theirsPath), kind);
  console.log(JSON.stringify(report, null, 2));
  if (report.conflicts.length) {
    console.error(`остановка: ${report.conflicts.length} расхождений, файл не записан`);
    process.exit(1);
  }
  writeFileSync(outPath, JSON.stringify(result, null, 2) + "\n", "utf8");
  console.log(`записано: ${outPath}`);
}

if (process.argv[1] && process.argv[1].endsWith("merge-content.ts")) main();
