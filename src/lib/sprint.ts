import "server-only";
import { and, asc, eq, gt, inArray, isNull, or, desc } from "drizzle-orm";
import { track } from "@/lib/analytics";
import { db, schema } from "@/lib/db";
import { pick, type Lang } from "@/lib/i18n";
import { correctPairsOf, maxPointsFor, validatePairs, type Answer } from "@/lib/practice";
import { mathToHtml } from "@/lib/math";
import { latexToPlain } from "@/lib/math-plain";
import { can } from "@/lib/plans";
import { scoreAnswer, scoreMatching } from "@/lib/scoring";
import { seededShuffle } from "@/lib/shuffle";
import { pickSprintTasks, sprintActive, summarizeSprint, SPRINT_MS, SPRINT_TASKS } from "@/lib/sprint-rules";
import { studentsOf } from "@/lib/school";
import { getTier } from "@/lib/subscriptions";
import { visibleStatuses } from "@/lib/content-status";

const { sprints, sprintAnswers, questions, options, topics } = schema;

/** Кто отвечает: ученик с куратором. Только ученик на тарифе Pro (см. «pro» в plans.ts). */
export interface StudentCtx {
  id: string;
  role: string;
  curatorId: string | null;
}

export type CreateSprintResult = { ok: true; id: string } | { ok: false; error: "active" | "few" | "topic" };

/** Запуск пятиминутки: 5 заданий темы, таймер SPRINT_MS. Одновременно у куратора — одна. */
export async function createSprint(curatorId: string, topicId: string, now = Date.now()): Promise<CreateSprintResult> {
  if (await activeSprintOf(curatorId, now)) return { ok: false, error: "active" };
  const [topic] = await db.select({ id: topics.id }).from(topics).where(eq(topics.id, topicId)).limit(1);
  if (!topic) return { ok: false, error: "topic" };
  const rows = await db
    .select({ id: questions.id })
    .from(questions)
    .where(and(eq(questions.topicId, topicId), inArray(questions.status, visibleStatuses())));
  if (rows.length < SPRINT_TASKS) return { ok: false, error: "few" };

  const id = crypto.randomUUID();
  const picked = pickSprintTasks(
    rows.map((r) => r.id),
    id,
  );
  await db.insert(sprints).values({
    id,
    curatorId,
    topicId,
    questionIds: JSON.stringify(picked),
    startedAt: new Date(now),
    endsAt: new Date(now + SPRINT_MS),
    endedAt: null,
  });
  return { ok: true, id };
}

/** Действующая пятиминутка куратора (или null). */
export async function activeSprintOf(curatorId: string, now = Date.now()) {
  const [row] = await db
    .select()
    .from(sprints)
    .where(and(eq(sprints.curatorId, curatorId), gt(sprints.endsAt, new Date(now)), or(isNull(sprints.endedAt), gt(sprints.endedAt, new Date(now)))))
    .orderBy(desc(sprints.startedAt))
    .limit(1);
  return row ?? null;
}

/** Куратор завершает пятиминутку досрочно. Ответы уже принятые сохраняются. */
export async function endSprint(curatorId: string, sprintId: string, now = Date.now()): Promise<boolean> {
  const done = await db
    .update(sprints)
    .set({ endedAt: new Date(now) })
    .where(and(eq(sprints.id, sprintId), eq(sprints.curatorId, curatorId), isNull(sprints.endedAt), gt(sprints.endsAt, new Date(now))))
    .returning({ id: sprints.id });
  return done.length > 0;
}

/** Для баннера ученика: действующая пятиминутка его куратора. */
export async function activeSprintForStudent(student: StudentCtx, now = Date.now()): Promise<{ id: string; endsAt: number } | null> {
  if (student.role !== "student" || !student.curatorId) return null;
  const row = await activeSprintOf(student.curatorId, now);
  return row ? { id: row.id, endsAt: row.endsAt.getTime() } : null;
}

// ---------- монитор куратора (поллинг) ----------

export interface MonitorPayload {
  id: string;
  topicName: string;
  serverNow: number;
  endsAt: number;
  endedAt: number | null;
  active: boolean;
  total: number;
  students: { id: string; name: string; answered: number; correct: number; state: "not_started" | "solving" | "done" }[];
  tasks: { questionId: string; n: number; prompt: string; answered: number; correct: number; percent: number | null }[];
}

/** Состояние пятиминутки для куратора: кто решает, верных у каждого, % верных по заданиям. Чужую пятиминутку не отдаём. */
export async function sprintForCurator(curatorId: string, sprintId: string, lang: Lang, now = Date.now()): Promise<MonitorPayload | null> {
  const [s] = await db
    .select({ row: sprints, topicNameRu: topics.nameRu, topicNameKz: topics.nameKz })
    .from(sprints)
    .innerJoin(topics, eq(sprints.topicId, topics.id))
    .where(and(eq(sprints.id, sprintId), eq(sprints.curatorId, curatorId)))
    .limit(1);
  if (!s) return null;
  const ids = JSON.parse(s.row.questionIds) as string[];
  const [qRows, facts, group] = await Promise.all([
    db.select({ id: questions.id, promptRu: questions.promptRu, promptKz: questions.promptKz }).from(questions).where(inArray(questions.id, ids)),
    db
      .select({ userId: sprintAnswers.userId, questionId: sprintAnswers.questionId, isCorrect: sprintAnswers.isCorrect })
      .from(sprintAnswers)
      .where(eq(sprintAnswers.sprintId, sprintId)),
    studentsOf(curatorId),
  ]);
  const summary = summarizeSprint(
    group.map((g) => g.id),
    ids,
    facts,
  );
  const names = new Map(group.map((g) => [g.id, g.name ?? ""]));
  const prompts = new Map(qRows.map((q) => [q.id, pick(lang, q.promptRu, q.promptKz).text]));
  const endsAt = s.row.endsAt.getTime();
  const endedAt = s.row.endedAt?.getTime() ?? null;
  return {
    id: s.row.id,
    topicName: lang === "kz" ? s.topicNameKz : s.topicNameRu,
    serverNow: now,
    endsAt,
    endedAt,
    active: sprintActive({ endsAt, endedAt }, now),
    total: ids.length,
    students: summary.students.map((st) => ({ id: st.userId, name: names.get(st.userId) ?? "", answered: st.answered, correct: st.correct, state: st.state })),
    tasks: summary.tasks.map((tk, i) => ({
      questionId: tk.questionId,
      n: i + 1,
      prompt: (prompts.get(tk.questionId) ?? "").slice(0, 120),
      answered: tk.answered,
      correct: tk.correct,
      percent: tk.percent,
    })),
  };
}

/** Последние пятиминутки куратора — для списка на странице. */
export async function recentSprints(curatorId: string, limit = 5) {
  const rows = await db
    .select({ id: sprints.id, startedAt: sprints.startedAt, endsAt: sprints.endsAt, endedAt: sprints.endedAt, topicNameRu: topics.nameRu, topicNameKz: topics.nameKz })
    .from(sprints)
    .innerJoin(topics, eq(sprints.topicId, topics.id))
    .where(eq(sprints.curatorId, curatorId))
    .orderBy(desc(sprints.startedAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    startedAt: r.startedAt.getTime(),
    endsAt: r.endsAt.getTime(),
    endedAt: r.endedAt?.getTime() ?? null,
    topicRu: r.topicNameRu,
    topicKz: r.topicNameKz,
  }));
}

// ---------- вид ученика ----------

export interface SprintOptionView {
  id: string;
  text: string;
  textHtml: string;
}

export interface SprintTaskView {
  id: string;
  n: number;
  type: "single" | "multiple" | "matching";
  prompt: string;
  /** Условие с готовой разметкой (формулы отрендерены) */
  promptHtml: string;
  stimulus: string | null;
  options: SprintOptionView[];
  left: SprintOptionView[];
  right: SprintOptionView[];
  /** Свой ответ ученика (без проверки) */
  answered: boolean;
  selectedIds: string[];
  selectedPairs: Record<string, string>;
  /** Только после конца пятиминутки */
  feedback: { isCorrect: boolean; points: number; maxPoints: number; correctIds: string[]; correctPairs: Record<string, string>; explanation: string } | null;
}

export interface SprintStudentView {
  id: string;
  active: boolean;
  endsAt: number;
  endedAt: number | null;
  serverNow: number;
  answered: number;
  total: number;
  /** Верных — только после конца */
  correct: number | null;
  tasks: SprintTaskView[];
}

function parseSelected(type: "single" | "multiple" | "matching", raw: string): { ids: string[]; pairs: Record<string, string> } {
  const v = JSON.parse(raw) as unknown;
  if (type === "matching") return { ids: [], pairs: v && !Array.isArray(v) ? (v as Record<string, string>) : {} };
  return { ids: Array.isArray(v) ? (v as string[]) : [], pairs: {} };
}

export type StudentSprintResult = { ok: true; view: SprintStudentView } | { ok: false; error: "not_found" | "forbidden" | "plan_required" };

/** Пятиминутка глазами ученика. Верные ответы и разбор — только когда она закончилась. */
export async function sprintForStudent(sprintId: string, student: StudentCtx, lang: Lang, now = Date.now()): Promise<StudentSprintResult> {
  const [row] = await db.select().from(sprints).where(eq(sprints.id, sprintId)).limit(1);
  if (!row) return { ok: false, error: "not_found" };
  if (student.role !== "student" || student.curatorId !== row.curatorId) return { ok: false, error: "forbidden" };
  if (!can(await getTier(student.id, now), "pro")) return { ok: false, error: "plan_required" };

  const ids = JSON.parse(row.questionIds) as string[];
  const endsAt = row.endsAt.getTime();
  const endedAt = row.endedAt?.getTime() ?? null;
  const active = sprintActive({ endsAt, endedAt }, now);
  const ended = !active;

  const [qRows, oRows, mine] = await Promise.all([
    db.select().from(questions).where(inArray(questions.id, ids)),
    db.select().from(options).where(inArray(options.questionId, ids)).orderBy(asc(options.sortOrder)),
    db.select().from(sprintAnswers).where(and(eq(sprintAnswers.sprintId, sprintId), eq(sprintAnswers.userId, student.id))),
  ]);

  const tasks: SprintTaskView[] = [];
  for (const [i, qid] of ids.entries()) {
    const q = qRows.find((r) => r.id === qid);
    if (!q) continue;
    const opts = oRows.filter((o) => o.questionId === qid);
    const a = mine.find((m) => m.questionId === qid);
    const sel = a ? parseSelected(q.type, a.selected) : { ids: [], pairs: {} };
    const toView = (o: (typeof opts)[number]): SprintOptionView => {
      const raw = pick(lang, o.textRu, o.textKz).text;
      return { id: o.id, text: latexToPlain(raw), textHtml: mathToHtml(raw) };
    };
    const isMatching = q.type === "matching";
    tasks.push({
      id: q.id,
      n: i + 1,
      type: q.type,
      prompt: latexToPlain(pick(lang, q.promptRu, q.promptKz).text),
      promptHtml: mathToHtml(pick(lang, q.promptRu, q.promptKz).text),
      stimulus: q.stimulusRu ? pick(lang, q.stimulusRu, q.stimulusKz).text : null,
      options: isMatching ? [] : seededShuffle(opts, `${sprintId}:${qid}`).map(toView),
      left: isMatching ? opts.filter((o) => o.pairRole === "left").map(toView) : [],
      right: isMatching ? seededShuffle(opts.filter((o) => o.pairRole === "right"), `${sprintId}:${qid}`).map(toView) : [],
      answered: !!a,
      selectedIds: sel.ids,
      selectedPairs: sel.pairs,
      feedback:
        ended && a
          ? {
              isCorrect: a.isCorrect,
              points: a.points,
              maxPoints: a.maxPoints,
              correctIds: isMatching ? [] : opts.filter((o) => o.isCorrect).map((o) => o.id),
              correctPairs: isMatching ? correctPairsOf(opts) : {},
              explanation: pick(lang, q.explanationRu, q.explanationKz).text,
            }
          : ended
            ? {
                isCorrect: false,
                points: 0,
                maxPoints: maxPointsFor(q.type),
                correctIds: isMatching ? [] : opts.filter((o) => o.isCorrect).map((o) => o.id),
                correctPairs: isMatching ? correctPairsOf(opts) : {},
                explanation: pick(lang, q.explanationRu, q.explanationKz).text,
              }
            : null,
    });
  }

  return {
    ok: true,
    view: {
      id: row.id,
      active,
      endsAt,
      endedAt,
      serverNow: now,
      answered: mine.length,
      total: ids.length,
      correct: ended ? mine.filter((m) => m.isCorrect).length : null,
      tasks,
    },
  };
}

export type SprintAnswerResult =
  | { ok: true; answered: number; total: number; finished: boolean }
  | { ok: false; error: "not_found" | "forbidden" | "plan_required" | "ended" | "not_in_sprint" | "already_answered" | "bad_options" };

/**
 * Ответ ученика в пятиминутке. Проверка на сервере, результат не возвращаем: верно/неверно — только после конца.
 * Повторный ответ на то же задание запрещён.
 */
export async function answerSprint(sprintId: string, student: StudentCtx, questionId: string, answer: Answer, now = Date.now()): Promise<SprintAnswerResult> {
  const [row] = await db.select().from(sprints).where(eq(sprints.id, sprintId)).limit(1);
  if (!row) return { ok: false, error: "not_found" };
  if (student.role !== "student" || student.curatorId !== row.curatorId) return { ok: false, error: "forbidden" };
  if (!can(await getTier(student.id, now), "pro")) return { ok: false, error: "plan_required" };
  if (!sprintActive({ endsAt: row.endsAt.getTime(), endedAt: row.endedAt?.getTime() ?? null }, now)) return { ok: false, error: "ended" };
  const ids = JSON.parse(row.questionIds) as string[];
  if (!ids.includes(questionId)) return { ok: false, error: "not_in_sprint" };

  const [q] = await db.select().from(questions).where(eq(questions.id, questionId)).limit(1);
  if (!q) return { ok: false, error: "not_in_sprint" };
  const opts = await db.select().from(options).where(eq(options.questionId, questionId));

  let selected: string;
  let score: { points: number; maxPoints: number; isCorrect: boolean };
  if (q.type === "matching") {
    if (!("pairs" in answer)) return { ok: false, error: "bad_options" };
    const v = validatePairs(answer.pairs, opts);
    if (!v.ok) return { ok: false, error: "bad_options" };
    score = scoreMatching(correctPairsOf(opts), v.pairs);
    selected = JSON.stringify(v.pairs);
  } else {
    if (!("optionIds" in answer)) return { ok: false, error: "bad_options" };
    const unique = [...new Set(answer.optionIds)];
    const validIds = new Set(opts.filter((o) => o.pairRole == null).map((o) => o.id));
    if (!unique.length || unique.some((id) => !validIds.has(id))) return { ok: false, error: "bad_options" };
    if (q.type === "single" && unique.length !== 1) return { ok: false, error: "bad_options" };
    score = scoreAnswer(
      q.type,
      opts.filter((o) => o.isCorrect).map((o) => o.id),
      unique,
    );
    selected = JSON.stringify(unique);
  }

  const before = await db
    .select({ questionId: sprintAnswers.questionId })
    .from(sprintAnswers)
    .where(and(eq(sprintAnswers.sprintId, sprintId), eq(sprintAnswers.userId, student.id)));
  const inserted = await db
    .insert(sprintAnswers)
    .values({ sprintId, userId: student.id, questionId, selected, isCorrect: score.isCorrect, points: score.points, maxPoints: score.maxPoints, answeredAt: new Date(now) })
    .onConflictDoNothing()
    .returning({ questionId: sprintAnswers.questionId });
  if (!inserted.length) return { ok: false, error: "already_answered" };

  if (before.length === 0) await track(student.id, "quiz_started", { kind: "sprint" }, now);
  await track(student.id, "quiz_answered", { kind: "sprint", correct: score.isCorrect }, now);
  return { ok: true, answered: before.length + 1, total: ids.length, finished: before.length + 1 >= ids.length };
}
