/** Освоение темы — по последнему ответу на каждый вопрос темы. */
export const WEAK_THRESHOLD = 0.6;
export const MIN_ANSWERED_FOR_VERDICT = 3;

export interface TopicMastery {
  answered: number;
  total: number;
  correct: number;
  accuracy: number | null;
  level: "new" | "weak" | "ok" | "strong";
}

export function topicMastery(totalQuestions: number, lastResults: boolean[]): TopicMastery {
  const answered = lastResults.length;
  const correct = lastResults.filter(Boolean).length;
  const accuracy = answered ? correct / answered : null;
  let level: TopicMastery["level"] = "new";
  if (answered >= MIN_ANSWERED_FOR_VERDICT && accuracy !== null) {
    level = accuracy < WEAK_THRESHOLD ? "weak" : accuracy < 0.85 ? "ok" : "strong";
  }
  return { answered, total: totalQuestions, correct, accuracy, level };
}
