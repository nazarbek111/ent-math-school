/**
 * Генератор docs/manual-review.md — задания для ручной проверки учителем.
 * Источник: content/questions/*.json (только чтение). Запуск: npm run docs:review.
 *
 * Разделы:
 *  1. Без автопроверки — задания без verify (верность проверяет учитель по решению).
 *  2. Проверить переводчиком — задания с пометкой «переводчик» в reviewNote (математика и грамотность).
 *     Задание из раздела 1, которое попало и во второй, помечено «также переводчик».
 *  3. Типы ловушек — каждый неверный вариант с полем trap: задача, вариант, тип ошибки.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

type Text = { ru: string; kz: string };
type Option = { ru: string; kz: string; correct?: boolean; trap?: string };
type Pair = { left: Text; right: Text };
type Question = {
  id: string;
  topic: string;
  type: "single" | "multiple" | "matching";
  difficulty: number;
  prompt: Text;
  options: Option[];
  pairs?: Pair[];
  distractors?: (Text | string)[];
  explanation: Text;
  reviewNote: string;
  verify?: Record<string, unknown> | null;
};
type Topic = { id: string; sectionRu: string; nameRu: string };
type Bank = { topics: Topic[]; questions: Question[] };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "docs", "manual-review.md");

/** Подписи предметов так, как их читает учитель (не совпадают с nameRu в JSON). Ключ — id предмета. */
const SUBJECTS = [
  { id: "math", label: "Профиль «Математика»" },
  { id: "literacy", label: "Математическая грамотность" },
] as const;

const LETTERS = "ABCDEFGH";
const LEVEL = ["", "A", "B", "C"];
const TRAP_LABEL: Record<string, string> = {
  sign: "Знак",
  odz: "ОДЗ",
  formula: "Формула",
  calc: "Вычисление",
  condition: "Условие",
};
const TRANSLATOR = "переводчик";

/** Все файлы предмета (ручной набор и банк) объединяются: один предмет — один раздел в документе. */
function loadSubject(subjectId: string): Bank {
  const dir = path.join(ROOT, "content", "questions");
  const parts = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")) as { subject: { id: string }; topics: Topic[]; questions: Question[] })
    .filter((j) => j.subject.id === subjectId);
  const topics = [...new Map(parts.flatMap((p) => p.topics).map((t) => [t.id, t] as const)).values()];
  return { topics, questions: parts.flatMap((p) => p.questions) };
}

/** Текст в одну строку: переводы строк и вертикальная черта ломают строку таблицы и список. */
function oneLine(s: string): string {
  return s.replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
}

function cut(s: string, n: number): string {
  const c = oneLine(s);
  return c.length > n ? `${c.slice(0, n - 1)}…` : c;
}

function pairText(p: Pair): string {
  return `${p.left.ru} → ${p.right.ru}`;
}

/** Одно задание как блок markdown. mark — пометка, что задание есть и в другом разделе. */
function entry(q: Question, subjectLabel: string, sectionRu: string, topicName: string, mark: string | null): string {
  const lines: string[] = [];
  const level = LEVEL[q.difficulty] ?? "";
  const tail = mark ? ` · ${mark}` : "";
  lines.push(`#### ${q.id} · ${subjectLabel} · ${sectionRu} / ${topicName} · уровень ${level}${tail}`, "");
  lines.push(`- Условие (ru): ${oneLine(q.prompt.ru)}`);
  lines.push(`- Условие (kz): ${oneLine(q.prompt.kz)}`);
  if (q.type === "matching") {
    lines.push(`- Тип: соответствие. Пары: ${(q.pairs ?? []).map(pairText).join("; ")}`);
    if (q.distractors?.length) {
      const extra = q.distractors.map((d) => (typeof d === "string" ? d : d.ru));
      lines.push(`- Лишние: ${extra.join("; ")}`);
    }
  } else {
    const opts = q.options.map((o, i) => `${LETTERS[i]}) ${o.ru}${o.correct ? " ✔" : ""}`);
    lines.push(`- Варианты: ${opts.join(" · ")}`);
    const marked = q.options.map((o, i) => (o.correct ? LETTERS[i] : null)).filter(Boolean);
    lines.push(`- Отмеченный ответ: ${marked.join(", ")}`);
  }
  lines.push(`- Краткое решение: ${oneLine(q.explanation.ru)}`);
  if (q.verify) lines.push(`- Проверка вычислением: \`${JSON.stringify(q.verify)}\``);
  return lines.join("\n");
}

/**
 * Группы по разделу (sectionRu). Порядок разделов — по первому появлению их заданий в файле вопросов,
 * внутри раздела — порядок заданий в файле (так было в документе).
 */
function groupBySection(bank: Bank, items: Question[]): [string, Question[]][] {
  const topicById = new Map(bank.topics.map((t) => [t.id, t]));
  const fileOrder = new Map(bank.questions.map((q, i) => [q.id, i]));
  const groups = new Map<string, Question[]>();
  for (const q of [...items].sort((a, b) => (fileOrder.get(a.id) ?? 0) - (fileOrder.get(b.id) ?? 0))) {
    const section = topicById.get(q.topic)?.sectionRu ?? "Без раздела";
    if (!groups.has(section)) groups.set(section, []);
    groups.get(section)!.push(q);
  }
  return [...groups.entries()];
}

function topicName(bank: Bank, id: string): string {
  return bank.topics.find((t) => t.id === id)?.nameRu ?? id;
}

type Mark = { ids: Set<string>; text: string };
function sectionBlock(title: string, subjects: { label: string; bank: Bank; items: Question[]; mark?: Mark }[]): string {
  const out: string[] = [`# ${title}`, ""];
  for (const s of subjects) {
    if (!s.items.length) continue;
    out.push(`## ${s.label}`, "");
    for (const [sectionRu, qs] of groupBySection(s.bank, s.items)) {
      out.push(`### ${sectionRu}`, "");
      for (const q of qs) {
        const mark = s.mark && s.mark.ids.has(q.id) ? s.mark.text : null;
        out.push(entry(q, s.label, sectionRu, topicName(s.bank, q.topic), mark), "");
      }
    }
  }
  return out.join("\n");
}

function trapSection(banks: { label: string; bank: Bank }[]): string {
  const rows: string[] = [];
  const perType = new Map<string, number>();
  for (const { bank } of banks) {
    for (const q of bank.questions) {
      q.options.forEach((o, i) => {
        if (!o.trap) return;
        const label = TRAP_LABEL[o.trap] ?? o.trap;
        perType.set(label, (perType.get(label) ?? 0) + 1);
        // Вертикальная черта внутри модуля |x| ломает таблицу: экранируем
        const esc = (x: string) => x.replace(/\|/g, "\\|");
        rows.push(`| ${esc(oneLine(q.id))} · ${esc(cut(q.prompt.ru, 110))} | ${LETTERS[i]}) ${esc(cut(o.ru, 70))} | ${label} |`);
      });
    }
  }
  const summary = [...perType.entries()].map(([k, v]) => `${k} — ${v}`).join("; ");
  return [
    "# Типы ловушек — проверить учителю",
    "",
    "У каждого неверного варианта банка указан тип ошибки, по которому ученику показывают «частые ошибки» и тренировку (раздел «Твои частые ошибки» в профиле). Тип выставлен по условию и решению задачи, а не по статистике ответов: его нужно проверить. Если тип не подходит, поправьте `trap` в `content/questions/*.json` (значения: sign, odz, formula, calc, condition) или уберите его у варианта.",
    "",
    `Всего: ${rows.length} вариантов. По типам: ${summary}.`,
    "",
    "| Задача | Вариант | Тип |",
    "|---|---|---|",
    ...rows,
    "",
  ].join("\n");
}

function main() {
  const banks = SUBJECTS.map((s) => ({ label: s.label, bank: loadSubject(s.id) }));

  const noCheck: Question[] = [];
  const translator: Question[] = [];
  for (const { bank } of banks) {
    for (const q of bank.questions) {
      if (!q.verify) noCheck.push(q);
      if (q.reviewNote.includes(TRANSLATOR)) translator.push(q);
    }
  }
  const noCheckIds = new Set(noCheck.map((q) => q.id));
  const translatorIds = new Set(translator.map((q) => q.id));
  const both = noCheck.filter((q) => translatorIds.has(q.id)).length;

  const sec1Subjects = banks.map((s) => ({
    label: s.label,
    bank: s.bank,
    items: s.bank.questions.filter((q) => noCheckIds.has(q.id)),
    mark: { ids: translatorIds, text: "также переводчик" },
  }));
  const sec2Subjects = banks.map((s) => ({
    label: s.label,
    bank: s.bank,
    items: s.bank.questions.filter((q) => translatorIds.has(q.id)),
    mark: { ids: noCheckIds, text: "также без автопроверки" },
  }));

  const n1 = noCheck.length;
  const n2 = translator.length;
  const header = [
    "# Задания для ручной проверки",
    "",
    "Файл создан из `content/questions/*.json` генератором `scripts/gen-manual-review.ts` (запуск: `npm run docs:review`). Не редактируйте вручную: правки делайте в JSON и пересоберите. Для печати и учителя: по разделам, с условием на двух языках, вариантами, отмеченным ответом и кратким решением.",
    "",
    `Состав: **${n1}** заданий без автопроверки (раздел 1) и **${n2}** заданий с пометкой «проверить переводчиком» (раздел 2). Задания из раздела 1, которые попали и в раздел 2 (${both}), в обоих разделах отмечены.`,
    "",
    "Отметка ✔ — верный вариант по банку. Для заданий без автопроверки верность проверяет учитель по решению.",
    "",
    "---",
    "",
  ].join("\n");

  const parts = [
    header,
    sectionBlock(`Раздел 1. Без автопроверки (${n1})`, sec1Subjects),
    "---",
    "",
    sectionBlock(`Раздел 2. Проверить переводчиком (${n2})`, sec2Subjects),
    "---",
    "",
    trapSection(banks),
  ];
  writeFileSync(OUT, parts.join("\n"), "utf8");
  console.log(`docs/manual-review.md: раздел 1 — ${n1}, раздел 2 — ${n2} (в обоих: ${both}), ловушек — ${trapCount(banks)}`);
}

function trapCount(banks: { bank: Bank }[]): number {
  return banks.reduce((s, { bank }) => s + bank.questions.reduce((a, q) => a + q.options.filter((o) => o.trap).length, 0), 0);
}

main();
