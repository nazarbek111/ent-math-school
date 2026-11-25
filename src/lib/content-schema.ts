import { z } from "zod";

const i18n = z.object({ ru: z.string().min(1), kz: z.string().min(1).optional() });
const id = z.string().regex(/^[a-z0-9-]+$/, "только a-z, 0-9 и дефис");

export const optionSchema = z.object({
  ru: z.string().min(1),
  kz: z.string().min(1).optional(),
  correct: z.boolean().default(false),
});

export const questionSchema = z
  .object({
    id,
    topic: id,
    type: z.enum(["single", "multiple"]),
    difficulty: z.number().int().min(1).max(3).default(2),
    prompt: i18n,
    options: z.array(optionSchema).min(3).max(8),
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
    status: z.enum(["draft", "reviewed", "published"]).default("draft"),
  })
  .superRefine((q, ctx) => {
    const n = q.options.filter((o) => o.correct).length;
    if (q.type === "single" && n !== 1)
      ctx.addIssue({ code: "custom", message: `${q.id}: у single должен быть ровно 1 верный вариант, сейчас ${n}` });
    if (q.type === "multiple" && n < 1) ctx.addIssue({ code: "custom", message: `${q.id}: у multiple нужен хотя бы 1 верный вариант` });
    if (q.status !== "draft" && !q.verifiedAt)
      ctx.addIssue({ code: "custom", message: `${q.id}: статус ${q.status} без verifiedAt — сначала проверь и поставь дату` });
  });

export const contentFileSchema = z.object({
  subject: z.object({ id, nameRu: z.string(), nameKz: z.string(), sortOrder: z.number().int() }),
  topics: z.array(z.object({ id, sectionRu: z.string(), sectionKz: z.string(), nameRu: z.string(), nameKz: z.string() })).min(1),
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

/** Конспекты уроков курса. Урок = тема из банка задач. */
export const lessonsSchema = z.object({
  note: z.string().optional(),
  lessons: z.array(
    z.object({
      topic: id,
      minutes: z.number().int().min(1).max(60),
      formulas: z.array(id).default([]),
      theory: z.array(bi).min(1),
      example: z.object({ problem: bi, steps: z.array(bi).min(1), answer: bi }),
      mistakes: z.array(bi).default([]),
    }),
  ),
});
export type Lessons = z.infer<typeof lessonsSchema>;
