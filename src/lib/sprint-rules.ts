/**
 * Пятиминутка — чистые правила без базы (покрыты tests/teacher-requests.test.ts).
 * Куратор запускает SPRINT_TASKS заданий одной темы на SPRINT_MS. Действующий конец = min(endsAt, endedAt).
 */
import { seededShuffle } from "@/lib/shuffle";

export const SPRINT_TASKS = 5;
export const SPRINT_MS = 5 * 60 * 1000;

export interface SprintTimes {
  endsAt: number;
  endedAt: number | null;
}

/** Когда пятиминутка закончилась на самом деле: по таймеру или раньше, если куратор завершил её сам. */
export function sprintEnd(s: SprintTimes): number {
  return s.endedAt === null ? s.endsAt : Math.min(s.endsAt, s.endedAt);
}

export function sprintActive(s: SprintTimes, now: number): boolean {
  return now < sprintEnd(s);
}

/** Задания пятиминутки: SPRINT_TASKS из пула темы, порядок задаёт seed (id пятиминутки). */
export function pickSprintTasks(ids: string[], seed: string, n = SPRINT_TASKS): string[] {
  return seededShuffle(ids, seed).slice(0, n);
}

export type StudentSprintState = "not_started" | "solving" | "done";

export function studentSprintState(answered: number, total: number): StudentSprintState {
  if (answered === 0) return "not_started";
  return answered >= total ? "done" : "solving";
}

/** Процент верных; null — никто не ответил. Считаем от тех, кто ответил на задание. */
export function percentCorrect(correct: number, answered: number): number | null {
  return answered === 0 ? null : Math.round((correct / answered) * 100);
}

export interface SprintAnswerFact {
  userId: string;
  questionId: string;
  isCorrect: boolean;
}

export interface SprintSummary {
  students: { userId: string; answered: number; correct: number; state: StudentSprintState }[];
  tasks: { questionId: string; answered: number; correct: number; percent: number | null }[];
}

/**
 * Сводка для куратора: кто решает, сколько верных у каждого и по каждому заданию — % верных.
 * studentIds — вся группа: тот, кто не начал, тоже попадает в список.
 */
export function summarizeSprint(studentIds: string[], taskIds: string[], facts: SprintAnswerFact[], total = taskIds.length): SprintSummary {
  const students = studentIds.map((userId) => {
    const mine = facts.filter((f) => f.userId === userId);
    const answered = mine.length;
    return { userId, answered, correct: mine.filter((f) => f.isCorrect).length, state: studentSprintState(answered, total) };
  });
  const tasks = taskIds.map((questionId) => {
    const on = facts.filter((f) => f.questionId === questionId);
    const correct = on.filter((f) => f.isCorrect).length;
    return { questionId, answered: on.length, correct, percent: percentCorrect(correct, on.length) };
  });
  return { students, tasks };
}

/** «04:59» — остаток таймера для показа. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
