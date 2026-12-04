import { createClient } from "@libsql/client";

/**
 * Прямой доступ к тестовой базе — только для фикстур (истечение тарифа, правильные ответы для пробника).
 * Пользовательские сценарии идут через интерфейс.
 */
const client = createClient({ url: process.env.E2E_DB_URL! });

export async function userIdByEmail(email: string): Promise<string> {
  const r = await client.execute({ sql: "SELECT id FROM users WHERE email = ?", args: [email] });
  if (!r.rows.length) throw new Error(`нет пользователя ${email}`);
  return String(r.rows[0].id);
}

/** Конец всех подписок пользователя — в прошлое (тариф истёк). */
export async function expireSubscriptions(userId: string): Promise<void> {
  await client.execute({ sql: "UPDATE subscriptions SET ends_at = ? WHERE user_id = ?", args: [Date.now() - 60_000, userId] });
}

/** Правильные варианты одиночного/множественного задания. */
export async function correctOptionIds(questionId: string): Promise<string[]> {
  const r = await client.execute({ sql: "SELECT id FROM options WHERE question_id = ? AND is_correct = 1", args: [questionId] });
  return r.rows.map((x) => String(x.id));
}

/** Пары соответствия: левая строка → верная правая. */
export async function correctPairs(questionId: string): Promise<Record<string, string>> {
  const r = await client.execute({ sql: "SELECT id, match_of FROM options WHERE question_id = ? AND pair_role = 'left'", args: [questionId] });
  return Object.fromEntries(r.rows.map((x) => [String(x.id), String(x.match_of)]));
}

export type QType = "single" | "multiple" | "matching";

/** Задания попытки в порядке показа: тип и группа «по контексту» (если есть). */
export async function attemptQuestions(attemptId: string): Promise<{ id: string; type: QType; contextId: string | null }[]> {
  const a = await client.execute({ sql: "SELECT question_ids FROM attempts WHERE id = ?", args: [attemptId] });
  const ids = JSON.parse(String(a.rows[0].question_ids)) as string[];
  const out: { id: string; type: QType; contextId: string | null }[] = [];
  for (const id of ids) {
    const q = await client.execute({ sql: "SELECT type, context_id FROM questions WHERE id = ?", args: [id] });
    out.push({ id, type: String(q.rows[0].type) as QType, contextId: q.rows[0].context_id === null ? null : String(q.rows[0].context_id) });
  }
  return out;
}

/** Тема, где заданий не меньше min (для пятиминутки). */
export async function topicWithQuestions(min: number): Promise<string> {
  const r = await client.execute({
    sql: "SELECT topic_id, count(*) AS n FROM questions GROUP BY topic_id HAVING n >= ? ORDER BY n DESC LIMIT 1",
    args: [min],
  });
  if (!r.rows.length) throw new Error(`нет темы с ${min} заданиями`);
  return String(r.rows[0].topic_id);
}

export async function close(): Promise<void> {
  client.close();
}

/** Код куратора (для привязки ученика). Из базы — надёжнее, чем разбирать страницу. */
export async function curatorCodeByEmail(email: string): Promise<string> {
  const r = await client.execute({ sql: "SELECT curator_code FROM users WHERE email = ?", args: [email] });
  return String(r.rows[0].curator_code);
}

/** Последние записи лога клиентских ошибок (без пользователя — только текст и адрес экрана). */
export async function clientErrorsContaining(text: string): Promise<{ message: string; path: string }[]> {
  const r = await client.execute({ sql: "SELECT message, path FROM client_errors WHERE message LIKE ? ORDER BY id DESC", args: [`%${text}%`] });
  return r.rows.map((x) => ({ message: String(x.message), path: String(x.path) }));
}

/** Неверные варианты одиночного/множественного задания (для ответов, которые должны не пройти проверку). */
export async function wrongOptionIds(questionId: string): Promise<string[]> {
  const r = await client.execute({ sql: "SELECT id FROM options WHERE question_id = ? AND is_correct = 0 AND pair_role IS NULL", args: [questionId] });
  return r.rows.map((x) => String(x.id));
}
