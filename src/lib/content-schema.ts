import { z } from "zod";

const i18n = z.object({ ru: z.string().min(1), kz: z.string().min(1).optional() });
const id = z.string().regex(/^[a-z0-9-]+$/, "только a-z, 0-9 и дефис");

export const TRAP_VALUES = ["sign", "odz", "formula", "calc", "condition"] as const;

export const optionSchema = z
  .object({
    ru: z.string().min(1),
    kz: z.string().min(1).optional(),
    correct: z.boolean().default(false),
    /** Тип ловушки неверного варианта: знак, ОДЗ, формула, вычисление, условие. У верного не ставится. */
    trap: z.enum(TRAP_VALUES).optional(),
  })
  .refine((o) => !(o.correct && o.trap), { message: "у верного варианта не бывает ловушки" });

/** Шаг разбора. mistake: true — на этом шаге типичная ошибка (в UI помечается красной ручкой). */
export const stepSchema = z.object({
  ru: z.string().min(1),
  kz: z.string().min(1).optional(),
  mistake: z.boolean().default(false),
});
export type SolutionStep = z.infer<typeof stepSchema>;

/**
 * Рисунок — SVG-разметка отдельно для каждого языка (подписи). Цвета — классы из globals.css (токены темы).
 * Скриптов, обработчиков событий, внешних ссылок и foreignObject в рисунке нет.
 */
export const figureSchema = z
  .object({ ru: z.string(), kz: z.string() })
  .superRefine((f, ctx) => {
    for (const svg of [f.ru, f.kz]) {
      if (!/^<svg[\s\S]*<\/svg>$/.test(svg)) ctx.addIssue({ code: "custom", message: "рисунок: нужна разметка <svg>…</svg>" });
      if (/<script|\son[a-z]+\s*=|javascript:|<foreignObject|href=/i.test(svg)) ctx.addIssue({ code: "custom", message: "рисунок: запрещённые элементы или атрибуты" });
    }
  });
export type Figure = z.infer<typeof figureSchema>;

export const questionSchema = z
  .object({
    id,
    topic: id,
    /** single — один верный из 4; multiple — один или несколько; matching — соответствие пар */
    type: z.enum(["single", "multiple", "matching"]),
    difficulty: z.number().int().min(1).max(3).default(2),
    /** Вопрос из группы «по контексту»: id блока contexts из того же файла */
    contextId: id.optional(),
    /** Пошаговый разбор: после ответа показывается по шагам. Для уровней B и C обязателен (см. content:check) */
    steps: z.array(stepSchema).min(2).max(12).optional(),
    /** Рисунок к условию (планиметрия, стереометрия, векторы, графики, тригонометрия) */
    figure: figureSchema.optional(),
    prompt: i18n,
    /** Для single и multiple: варианты ответа. Для matching не используется. */
    options: z.array(optionSchema).max(8).default([]),
    /**
     * Для matching: пары «левая часть → верная правая часть».
     * Порядок в файле не случаен только для проверки; в интерфейсе правая колонка перемешивается.
     */
    pairs: z.array(z.object({ left: i18n, right: i18n })).length(2).optional(),
    /** Для matching: лишние правые части, которые не являются верными ни для одной пары */
    distractors: z.array(i18n).max(4).default([]),
    explanation: i18n,
    source: z.object({
      title: z.string().min(1),
      url: z.url().optional(),
      /** Для права: точная норма */
      legalRef: z.string().optional(),
    }),
    /** YYYY-MM-DD — когда ЧЕЛОВЕК сверил ответ с источником */
    verifiedAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    /** Что уже известно о проверке: кто, где, что осталось */
    reviewNote: z.string().optional(),
    /**
     * Для числового ответа: выражение, которым пересчитывается верный вариант.
     * Проверяется scripts/verify-answers.ts (ряд + - * / ^, sqrt, abs, pi, e).
     */
    /**
     * Проверка вычислением (scripts/verify-answers.ts). Ровно один вид:
     * expr — single: значение выражения равно верному варианту;
     * zero — multiple: предикат от x, равный 0 ровно для верных вариантов (x — текст варианта);
     * pairs — matching: для каждой проверяемой левой части значение expr равно её правой части.
     */
    verify: z
      .object({
        expr: z.string().min(1).max(200).optional(),
        zero: z.string().min(1).max(200).optional(),
        pairs: z.array(z.object({ left: z.string().min(1), expr: z.string().min(1).max(200) })).min(1).max(6).optional(),
      })
      .refine((v) => [v.expr, v.zero, v.pairs].filter((x) => x !== undefined).length === 1, "в verify ровно один вид проверки")
      .optional(),
    status: z.enum(["draft", "reviewed", "published"]).default("draft"),
  })
  .superRefine((q, ctx) => {
    const n = q.options.filter((o) => o.correct).length;
    if (q.type === "matching") {
      if (!q.pairs) ctx.addIssue({ code: "custom", message: `${q.id}: у matching нужны pairs` });
      if (q.options.length) ctx.addIssue({ code: "custom", message: `${q.id}: у matching options не используются` });
      const rights = [...(q.pairs ?? []).map((p) => p.right.ru), ...q.distractors.map((d) => d.ru)];
      if (new Set(rights).size !== rights.length)
        ctx.addIssue({ code: "custom", message: `${q.id}: правые части в matching должны быть различны` });
    } else {
      // ЕНТ: один верный — 4 варианта; один или несколько — 6 вариантов
      const want = q.type === "single" ? 4 : 6;
      if (q.options.length !== want) ctx.addIssue({ code: "custom", message: `${q.id}: у ${q.type} нужно ровно ${want} вариантов, сейчас ${q.options.length}` });
      if (q.pairs || q.distractors.length) ctx.addIssue({ code: "custom", message: `${q.id}: pairs/distractors только для matching` });
    }
    if (q.type === "single" && n !== 1)
      ctx.addIssue({ code: "custom", message: `${q.id}: у single должен быть ровно 1 верный вариант, сейчас ${n}` });
    if (q.type === "multiple" && (n < 1 || n > 3)) ctx.addIssue({ code: "custom", message: `${q.id}: у multiple от 1 до 3 верных, сейчас ${n}` });
    if (q.status !== "draft" && !q.verifiedAt)
      ctx.addIssue({ code: "custom", message: `${q.id}: статус ${q.status} без verifiedAt — сначала проверь и поставь дату` });
  });

export const contentFileSchema = z.object({
  subject: z.object({ id, nameRu: z.string(), nameKz: z.string(), sortOrder: z.number().int() }),
  topics: z.array(z.object({ id, sectionRu: z.string(), sectionKz: z.string(), nameRu: z.string(), nameKz: z.string() })).min(1),
  /** Общие условия для группы вопросов «по контексту» (текст, таблица, рисунок) */
  contexts: z.array(z.object({ id, stimulusRu: z.string().min(1), stimulusKz: z.string().min(1).optional() })).default([]),
  questions: z.array(questionSchema),
});

export type ContentFile = z.infer<typeof contentFileSchema>;
export type ContentQuestion = z.infer<typeof questionSchema>;

// ---------- справочные данные: хронология и словарь ----------

export const timelineSchema = z
  .object({
    note: z.string().optional(),
    eras: z.array(z.object({ id, nameRu: z.string(), nameKz: z.string(), fromYear: z.number().int(), toYear: z.number().int() })).min(1),
    events: z
      .array(
        z.object({
          id,
          era: id,
          /** Для сортировки; до н. э. — отрицательные */
          year: z.number().int(),
          labelRu: z.string(),
          labelKz: z.string(),
          titleRu: z.string(),
          titleKz: z.string(),
        }),
      )
      .min(4),
  })
  .superRefine((tl, ctx) => {
    const eras = new Set(tl.eras.map((e) => e.id));
    const seen = new Set<string>();
    for (const e of tl.events) {
      if (!eras.has(e.era)) ctx.addIssue({ code: "custom", message: `событие ${e.id}: нет эпохи ${e.era}` });
      if (seen.has(e.id)) ctx.addIssue({ code: "custom", message: `повтор id события ${e.id}` });
      seen.add(e.id);
    }
  });

export const glossarySchema = z
  .object({
    note: z.string().optional(),
    branches: z.array(z.object({ id, nameRu: z.string(), nameKz: z.string() })),
    terms: z.array(
      z.object({
        id,
        branch: id,
        termRu: z.string(),
        termKz: z.string(),
        defRu: z.string(),
        defKz: z.string(),
        /** Ситуация, когда нужна формула: лицевая сторона карточки */
        situationRu: z.string().min(1),
        situationKz: z.string().min(1),
        /** Пример применения: число по формуле, проверенное вычислением */
        exampleRu: z.string().min(1),
        exampleKz: z.string().min(1),
        /** id терминов, с которыми часто путают */
        confuse: z.array(id).default([]),
      }),
    ),
  })
  .superRefine((g, ctx) => {
    const ids = new Set(g.terms.map((t) => t.id));
    const branches = new Set(g.branches.map((b) => b.id));
    for (const t of g.terms) {
      if (!branches.has(t.branch)) ctx.addIssue({ code: "custom", message: `термин ${t.id}: нет раздела ${t.branch}` });
      for (const c of t.confuse) if (!ids.has(c)) ctx.addIssue({ code: "custom", message: `термин ${t.id}: confuse → нет термина ${c}` });
    }
  });

export type Timeline = z.infer<typeof timelineSchema>;
export type Glossary = z.infer<typeof glossarySchema>;

const bi = z.object({ ru: z.string().min(1), kz: z.string().min(1) });

/** Пример в уроке: условие, шаги разбора (с отметкой типичной ошибки), ответ и проверки вычислением. */
export const lessonExampleSchema = z.object({
  problem: bi,
  steps: z.array(stepSchema).min(2).max(12),
  answer: bi,
  /** Проверка вычислением: для каждой пары expr и value значения совпадают (scripts/check-content.ts) */
  checks: z.array(z.object({ expr: z.string().min(1).max(200), value: z.string().min(1).max(200) })).default([]),
  figure: figureSchema.optional(),
});

/**
 * Микроурок = одна тема спецификации (docs/ent-format.md): теория (1 экран), 2–3 примера,
 * типичная ошибка, «проверь себя» — 3 задачи из банка этой темы (id).
 */
export const lessonsSchema = z.object({
  note: z.string().optional(),
  lessons: z.array(
    z.object({
      topic: id,
      minutes: z.number().int().min(1).max(60),
      formulas: z.array(id).default([]),
      theory: z.array(bi).min(1).max(6),
      examples: z.array(lessonExampleSchema).min(1).max(3),
      mistakes: z.array(bi).default([]),
      selfCheck: z.array(id).max(3).default([]),
    }),
  ),
});
export type Lessons = z.infer<typeof lessonsSchema>;
