/**
 * Достижения ученика — только из реальных данных (ответы, серия, пробники, входной тест).
 * Чистая функция без БД: покрыта tests/achievements.test.ts. Ничего не выдумываем и не «дарим» авансом.
 */
export interface AchievementInput {
  totalAnswered: number;
  totalCorrect: number;
  streak: number;
  diagnosticDone: boolean;
  examsFinished: number;
  /** Лучший результат пробника по профилю, баллы из 50; null — пробников не было */
  bestProfileExam: number | null;
}

export type AchievementId =
  | "first"
  | "ten"
  | "hundred"
  | "fiveHundred"
  | "streak3"
  | "streak7"
  | "streak30"
  | "diagnostic"
  | "firstExam"
  | "exam40"
  | "sniper";

export interface Achievement {
  id: AchievementId;
  /** Короткая надпись на значке: число или символ */
  badge: string;
  unlocked: boolean;
  /** Прогресс к открытию, 0..1 — для закрытых */
  progress: number;
  /** Сколько есть и сколько нужно (для подписи «37 / 100») */
  have: number;
  need: number;
}

const ratio = (have: number, need: number) => Math.max(0, Math.min(have / need, 1));

export function achievements(s: AchievementInput): Achievement[] {
  const accuracy = s.totalAnswered ? s.totalCorrect / s.totalAnswered : 0;
  const count = (id: AchievementId, badge: string, have: number, need: number): Achievement => ({
    id,
    badge,
    have: Math.min(have, need),
    need,
    unlocked: have >= need,
    progress: ratio(have, need),
  });
  const flag = (id: AchievementId, badge: string, ok: boolean): Achievement => ({ id, badge, have: ok ? 1 : 0, need: 1, unlocked: ok, progress: ok ? 1 : 0 });
  return [
    count("first", "1", s.totalAnswered, 1),
    count("ten", "10", s.totalAnswered, 10),
    count("hundred", "100", s.totalAnswered, 100),
    count("fiveHundred", "500", s.totalAnswered, 500),
    count("streak3", "3д", s.streak, 3),
    count("streak7", "7д", s.streak, 7),
    count("streak30", "30д", s.streak, 30),
    flag("diagnostic", "Σ", s.diagnosticDone),
    count("firstExam", "ЕНТ", s.examsFinished, 1),
    count("exam40", "40+", s.bestProfileExam ?? 0, 40),
    // Снайпер: точность 80%+ на 50 и больше ответах — до 50 ответов прогресс идёт по числу ответов
    {
      id: "sniper",
      badge: "80%",
      have: Math.min(s.totalAnswered, 50),
      need: 50,
      unlocked: s.totalAnswered >= 50 && accuracy >= 0.8,
      progress: s.totalAnswered < 50 ? ratio(s.totalAnswered, 50) * 0.9 : accuracy >= 0.8 ? 1 : ratio(accuracy, 0.8) * 0.99,
    },
  ];
}
