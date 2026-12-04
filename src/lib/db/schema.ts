import { sqliteTable, text, integer, real, primaryKey, uniqueIndex, index } from "drizzle-orm/sqlite-core";

/** Предмет: math */
export const subjects = sqliteTable("subjects", {
  id: text("id").primaryKey(),
  nameRu: text("name_ru").notNull(),
  nameKz: text("name_kz").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

/** Тема внутри предмета. section — раздел (эпоха / отрасль права). */
export const topics = sqliteTable("topics", {
  id: text("id").primaryKey(),
  subjectId: text("subject_id")
    .notNull()
    .references(() => subjects.id),
  sectionRu: text("section_ru").notNull(),
  sectionKz: text("section_kz").notNull(),
  nameRu: text("name_ru").notNull(),
  nameKz: text("name_kz").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const QUESTION_STATUSES = ["draft", "reviewed", "published"] as const;
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];

export const questions = sqliteTable(
  "questions",
  {
    id: text("id").primaryKey(),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id),
    /** single — один ответ, multiple — один или несколько, matching — соответствие пар (как на ЕНТ) */
    type: text("type", { enum: ["single", "multiple", "matching"] }).notNull(),
    difficulty: integer("difficulty").notNull().default(2),
    /** Группа «по контексту»: общий id и текст условия (копируется в каждое задание группы) */
    contextId: text("context_id"),
    stimulusRu: text("stimulus_ru"),
    stimulusKz: text("stimulus_kz"),
    promptRu: text("prompt_ru").notNull(),
    promptKz: text("prompt_kz"),
    explanationRu: text("explanation_ru").notNull(),
    explanationKz: text("explanation_kz"),
    /** Пошаговый разбор — JSON: [{ ru, kz, mistake }] */
    stepsJson: text("steps_json"),
    /** Рисунок — JSON: { ru, kz } (SVG) */
    figureJson: text("figure_json"),
    sourceTitle: text("source_title").notNull(),
    sourceUrl: text("source_url"),
    /** Для права: точная норма, например «ГК РК (Общая часть), ст. 17» */
    legalRef: text("legal_ref"),
    /** Дата, когда человек сверил ответ с источником (ISO). null — не сверено. */
    verifiedAt: text("verified_at"),
    /** Что осталось проверить — показываем ученику честно */
    reviewNote: text("review_note"),
    status: text("status", { enum: QUESTION_STATUSES }).notNull().default("draft"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("questions_topic_idx").on(t.topicId)],
);

/** Тип ловушки у неверного варианта: что ученик сделал не так. Для «моих ошибок» и тренировки по типу. */
export const TRAP_TYPES = ["sign", "odz", "formula", "calc", "condition"] as const;
export type TrapType = (typeof TRAP_TYPES)[number];

export const options = sqliteTable(
  "options",
  {
    id: text("id").primaryKey(),
    questionId: text("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    textRu: text("text_ru").notNull(),
    textKz: text("text_kz"),
    isCorrect: integer("is_correct", { mode: "boolean" }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    /** Для matching: left — строка с вопросом, right — вариант справа */
    pairRole: text("pair_role", { enum: ["left", "right"] }),
    /** Для matching у строки left: id правого варианта, который для неё верный */
    matchOf: text("match_of"),
    /** Только у неверного варианта single/multiple: тип ловушки (черновик, см. docs/ent-format.md) */
    trap: text("trap", { enum: TRAP_TYPES }),
  },
  (t) => [index("options_question_idx").on(t.questionId)],
);

export const ROLES = ["student", "curator"] as const;
export type Role = (typeof ROLES)[number];

/**
 * Пользователь. Сначала каждый — гость (id из cookie, email = null).
 * При регистрации гостевая строка «повышается» до аккаунта — прогресс сохраняется.
 */
export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    name: text("name"),
    /** null — гость */
    email: text("email"),
    /** scrypt$<salt>$<hash> */
    passwordHash: text("password_hash"),
    role: text("role", { enum: ROLES }).notNull().default("student"),
    /** Куратор ученика (users.id с role = curator) */
    curatorId: text("curator_id"),
    /** Код, по которому ученик привязывается к куратору (только у кураторов) */
    curatorCode: text("curator_code"),
    /** Когда дано согласие на обработку персональных данных (Закон РК № 94-V, ст. 8) */
    consentAt: integer("consent_at", { mode: "timestamp_ms" }),
    /** Ученик младше 18: согласие дал родитель / законный представитель */
    parentConsent: integer("parent_consent", { mode: "boolean" }).notNull().default(false),
    /** Email подтверждён (ссылка из письма). Требуется для привязки к куратору, только если почта настроена. */
    emailVerifiedAt: integer("email_verified_at", { mode: "timestamp_ms" }),
    /** Куратор отключён админом: входа нет, ученики отвязаны, данные сохранены. */
    disabledAt: integer("disabled_at", { mode: "timestamp_ms" }),
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email), uniqueIndex("users_curator_code_uq").on(t.curatorCode), index("users_curator_idx").on(t.curatorId)],
);

/** Сессии входа. В cookie лежит случайный токен, в базе — только его SHA-256. */
export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/**
 * Кэш ИИ-объяснений: одна и та же ошибка (вопрос + выбранные варианты + язык) объясняется один раз.
 * Персональных данных здесь нет — только id вопроса и вариантов.
 */
export const aiExplanations = sqliteTable("ai_explanations", {
  key: text("key").primaryKey(),
  text: text("text").notNull(),
  model: text("model").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const attempts = sqliteTable(
  "attempts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    subjectId: text("subject_id").references(() => subjects.id),
    topicId: text("topic_id").references(() => topics.id),
    mode: text("mode", { enum: ["topic", "mixed", "review", "exam", "diagnostic", "plan", "trap"] }).notNull(),
    /** Для mode = trap: по какому типу ошибки тренировка */
    trap: text("trap", { enum: TRAP_TYPES }),
    /** JSON-массив id вопросов в порядке показа */
    questionIds: text("question_ids").notNull(),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
    /** Только для пробника: до какого момента принимаются ответы */
    deadlineAt: integer("deadline_at", { mode: "timestamp_ms" }),
    /** Если попытка — выполнение домашки куратора */
    homeworkId: text("homework_id"),
  },
  (t) => [index("attempts_user_idx").on(t.userId)],
);

export const answers = sqliteTable(
  "answers",
  {
    id: text("id").primaryKey(),
    attemptId: text("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    questionId: text("question_id")
      .notNull()
      .references(() => questions.id),
    /** JSON-массив выбранных option id */
    selected: text("selected").notNull(),
    isCorrect: integer("is_correct", { mode: "boolean" }).notNull(),
    points: integer("points").notNull(),
    maxPoints: integer("max_points").notNull(),
    answeredAt: integer("answered_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    uniqueIndex("answers_attempt_question_uq").on(t.attemptId, t.questionId),
    index("answers_user_question_idx").on(t.userId, t.questionId),
  ],
);

/**
 * Черновик пробника: выбор ученика до сдачи. Без проверки и без «верно/неверно» —
 * проверка только при finish, после него черновики удаляются.
 */
export const examDrafts = sqliteTable(
  "exam_drafts",
  {
    attemptId: text("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    questionId: text("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    /** JSON: массив option id (single/multiple) или объект left → right (matching) */
    selected: text("selected").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.attemptId, t.questionId] })],
);

/** Очередь повторения (система Лейтнера). */
export const reviewItems = sqliteTable(
  "review_items",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    questionId: text("question_id")
      .notNull()
      .references(() => questions.id),
    box: integer("box").notNull(),
    dueAt: integer("due_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.questionId] }), index("review_due_idx").on(t.userId, t.dueAt)],
);

export const REPORT_REASONS = ["wrong_answer", "outdated", "unclear", "translation", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Жалобы учеников на вопросы — главный канал контроля качества контента. */
export const reports = sqliteTable(
  "reports",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    questionId: text("question_id")
      .notNull()
      .references(() => questions.id),
    reason: text("reason", { enum: REPORT_REASONS }).notNull(),
    comment: text("comment"),
    status: text("status", { enum: ["open", "resolved"] })
      .notNull()
      .default("open"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("reports_status_idx").on(t.status), uniqueIndex("reports_user_question_uq").on(t.userId, t.questionId)],
);


// ---------- онлайн-школа: курс, домашки, эфиры, сообщения, заявки ----------

/** Ученик отметил конспект урока прочитанным. Урок = тема. */
export const lessonProgress = sqliteTable(
  "lesson_progress",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id),
    readAt: integer("read_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.topicId] })],
);

/** Домашка куратора: тема (или смешанная) + срок. Выдаётся всем ученикам куратора. */
export const homework = sqliteTable(
  "homework",
  {
    id: text("id").primaryKey(),
    curatorId: text("curator_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** null — смешанная по всем темам */
    topicId: text("topic_id").references(() => topics.id),
    comment: text("comment"),
    dueAt: integer("due_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    /** true — всем ученикам куратора; false — только ученикам из homework_students */
    allStudents: integer("all_students", { mode: "boolean" }).notNull().default(true),
    /** Сколько задач (5–20). null — стандартная тренировка (10). */
    taskCount: integer("task_count"),
  },
  (t) => [index("homework_curator_idx").on(t.curatorId)],
);

/** Индивидуальная домашка: кому выдана, если allStudents = false. */
export const homeworkStudents = sqliteTable(
  "homework_students",
  {
    homeworkId: text("homework_id")
      .notNull()
      .references(() => homework.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.homeworkId, t.studentId] }), index("homework_students_student_idx").on(t.studentId)],
);

/** Онлайн-эфир куратора (Zoom / Meet / Telegram). */
export const lives = sqliteTable(
  "lives",
  {
    id: text("id").primaryKey(),
    curatorId: text("curator_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
    url: text("url").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("lives_curator_idx").on(t.curatorId)],
);

/** Сообщение куратора конкретному ученику. */
export const notes = sqliteTable(
  "notes",
  {
    id: text("id").primaryKey(),
    curatorId: text("curator_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    /** Кто написал. Чат двусторонний: получатель — другая сторона пары. */
    sender: text("sender", { enum: ["curator", "student"] })
      .notNull()
      .default("curator"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    /** Когда получатель прочитал сообщение */
    readAt: integer("read_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("notes_student_idx").on(t.studentId)],
);

export const REMINDER_KINDS = ["homework_24h", "live_1h"] as const;

/**
 * Напоминание ученику: домашка за сутки до срока (если не сдана) и эфир за час.
 * Создаёт cron (/api/cron/reminders) — и это всегда, даже без почты: виден в центре уведомлений.
 * Письмо уходит, только если настроена почта и у ученика подтверждён email (emailedAt — когда ушло).
 */
export const reminders = sqliteTable(
  "reminders",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: REMINDER_KINDS }).notNull(),
    /** id домашки или эфира */
    refId: text("ref_id").notNull(),
    /** Для домашки — тема (null — смешанная); для эфира — название */
    topicId: text("topic_id"),
    title: text("title"),
    url: text("url"),
    eventAt: integer("event_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    readAt: integer("read_at", { mode: "timestamp_ms" }),
    emailedAt: integer("emailed_at", { mode: "timestamp_ms" }),
  },
  (t) => [uniqueIndex("reminders_uq").on(t.kind, t.refId, t.userId), index("reminders_user_idx").on(t.userId)],
);

/** Заявка на обучение с главной страницы. Менеджер пишет в WhatsApp. */
export const leads = sqliteTable("leads", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  grade: text("grade", { enum: ["9", "10", "11", "graduate"] }).notNull(),
  plan: text("plan", { enum: ["starter", "pro", "vip", "unsure"] }).notNull(),
  lang: text("lang", { enum: ["ru", "kz"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  handledAt: integer("handled_at", { mode: "timestamp_ms" }),
});

// ---------- аккаунты и безопасность ----------

/**
 * Инвайт куратора: создаёт админ, одноразовый, 7 дней.
 * В базе — только SHA-256 от кода (сам код показывается админу один раз).
 */
export const invites = sqliteTable("invites", {
  codeHash: text("code_hash").primaryKey(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  usedByUserId: text("used_by_user_id"),
});

export const AUTH_TOKEN_KINDS = ["reset", "verify"] as const;
export type AuthTokenKind = (typeof AUTH_TOKEN_KINDS)[number];

/** Одноразовые ссылки: сброс пароля и подтверждение email. В базе — SHA-256 токена. */
export const authTokens = sqliteTable(
  "auth_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: AUTH_TOKEN_KINDS }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("auth_tokens_user_idx").on(t.userId)],
);

/** Счётчик запросов (окно по времени). Общий для всех инстансов сервера. */
export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  /** Конец окна, мс от эпохи */
  resetAt: integer("reset_at").notNull(),
});

// ---------- Telegram: только исходящие уведомления ученику ----------

/** Привязка ученика к чату Telegram. Храним только chat_id и язык уведомлений. */
export const telegramLinks = sqliteTable(
  "telegram_links",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    chatId: text("chat_id").notNull(),
    lang: text("lang", { enum: ["ru", "kz"] }).notNull(),
    linkedAt: integer("linked_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [uniqueIndex("telegram_links_chat_uq").on(t.chatId)],
);

/** Одноразовый код привязки (15 минут). В базе — только SHA-256 от кода. */
export const telegramCodes = sqliteTable(
  "telegram_codes",
  {
    codeHash: text("code_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lang: text("lang", { enum: ["ru", "kz"] }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("telegram_codes_user_idx").on(t.userId)],
);

/** Уже отправленное уведомление: не слать второй раз (kind + refId + ученик). */
export const telegramNotices = sqliteTable(
  "telegram_notices",
  {
    kind: text("kind").notNull(),
    refId: text("ref_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sentAt: integer("sent_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.refId, t.userId] })],
);

/** Служебное состояние, например offset для getUpdates. */
export const telegramState = sqliteTable("telegram_state", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/**
 * Подписка ученика (этап 4). Тариф действует с startsAt до endsAt (мс UTC; дату вводит админ по Алматы).
 * source: trial — пробная неделя при регистрации, manual — выдал админ (оплата вне сайта).
 * Прогресс и история ученика этой таблицей не управляются.
 */
export const subscriptions = sqliteTable(
  "subscriptions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    plan: text("plan", { enum: ["starter", "pro", "vip"] }).notNull(),
    startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
    endsAt: integer("ends_at", { mode: "timestamp_ms" }).notNull(),
    /** payment — подтверждённая оплата Kaspi (см. payments) */
    source: text("source", { enum: ["manual", "trial", "payment"] }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("subscriptions_user_idx").on(t.userId, t.endsAt)],
);

/**
 * Аналитика пилота (этап 6). Белый список имён и props — в src/lib/analytics.ts; сюда пишется только через track().
 * user_id — ссылка на аккаунт: удаление аккаунта удаляет и его события. Гостей не пишем.
 * props — короткий JSON без персональных данных (ограничение размера — в коде).
 */
export const events = sqliteTable(
  "events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    props: text("props").notNull().default("{}"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("events_name_time_idx").on(t.name, t.createdAt), index("events_user_time_idx").on(t.userId, t.createdAt)],
);

/** Ошибки JavaScript в браузере ученика: что сломалось и на каком экране. Без привязки к пользователю. */
export const clientErrors = sqliteTable("client_errors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  message: text("message").notNull(),
  stack: text("stack"),
  path: text("path").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

// ---------- тренажёр формул и пятиминутка (запросы учителей) ----------

/**
 * Карточка формулы в тренажёре: та же лестница, что у повтора ошибок (1 → 3 → 7 → 16 → 35 дней).
 * Новая карточка стартует с box 0; первый ответ переводит её в box 1. Логика — в src/lib/formula-srs.ts.
 */
export const formulaReviewItems = sqliteTable(
  "formula_review_items",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** id термина из content/formulas.json */
    termId: text("term_id").notNull(),
    box: integer("box").notNull(),
    dueAt: integer("due_at", { mode: "timestamp_ms" }).notNull(),
    /** Время последнего ответа: по нему считаем карточки за сегодня (лимит бесплатного уровня) */
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.termId] }), index("formula_review_due_idx").on(t.userId, t.dueAt)],
);

/**
 * Мини-тест «выбери верную формулу». items — JSON: [{ termId, options, chosen }].
 * termId (правильный ответ) наружу не отдаётся до ответа на это задание; проверка — только на сервере.
 */
export const formulaQuizzes = sqliteTable(
  "formula_quizzes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    items: text("items").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("formula_quizzes_user_idx").on(t.userId)],
);

/**
 * Пятиминутка: куратор запускает 5 заданий одной темы на 5 минут для своей группы.
 * endedAt — если куратор завершил раньше; действующий конец = min(endsAt, endedAt).
 */
export const sprints = sqliteTable(
  "sprints",
  {
    id: text("id").primaryKey(),
    curatorId: text("curator_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id),
    /** JSON-массив id заданий в порядке показа */
    questionIds: text("question_ids").notNull(),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    endsAt: integer("ends_at", { mode: "timestamp_ms" }).notNull(),
    endedAt: integer("ended_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("sprints_curator_idx").on(t.curatorId, t.startedAt)],
);

/** Ответ ученика в пятиминутке. Проверяется на сервере при отправке; наружу до конца не отдаётся. */
export const sprintAnswers = sqliteTable(
  "sprint_answers",
  {
    sprintId: text("sprint_id")
      .notNull()
      .references(() => sprints.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    questionId: text("question_id")
      .notNull()
      .references(() => questions.id),
    /** JSON: массив option id или объект пар (matching) */
    selected: text("selected").notNull(),
    isCorrect: integer("is_correct", { mode: "boolean" }).notNull(),
    points: integer("points").notNull(),
    maxPoints: integer("max_points").notNull(),
    answeredAt: integer("answered_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.sprintId, t.userId, t.questionId] }), index("sprint_answers_sprint_idx").on(t.sprintId)],
);

// ---------- оплата Kaspi вручную (запуск) ----------

export const PAYMENT_STATUSES = ["awaiting_receipt", "on_review", "paid", "rejected", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/**
 * Заказ на оплату тарифа переводом на Kaspi. Номер DP-XXXXXX — в комментарии к переводу, по нему админ находит платёж.
 * Статусы: awaiting_receipt → on_review (чек загружен) → paid | rejected; paid → refunded (возврат закрывает тариф).
 * Чек — файл вне public/, имя случайное; путь в receiptPath. Удаляется вместе с аккаунтом.
 * studentSeenAt — когда ученик увидел решение в центре уведомлений (точка в меню гаснет).
 */
export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    plan: text("plan", { enum: ["starter", "pro", "vip"] }).notNull(),
    amountKzt: integer("amount_kzt").notNull(),
    status: text("status", { enum: PAYMENT_STATUSES }).notNull(),
    consentAt: integer("consent_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    receiptPath: text("receipt_path"),
    receiptMime: text("receipt_mime"),
    receiptBytes: integer("receipt_bytes"),
    receiptAt: integer("receipt_at", { mode: "timestamp_ms" }),
    /** Причина отклонения — текст для ученика, без персональных данных */
    rejectReason: text("reject_reason"),
    reviewedAt: integer("reviewed_at", { mode: "timestamp_ms" }),
    subscriptionId: text("subscription_id"),
    refundedAt: integer("refunded_at", { mode: "timestamp_ms" }),
    studentSeenAt: integer("student_seen_at", { mode: "timestamp_ms" }),
  },
  (t) => [uniqueIndex("payments_code_uq").on(t.code), index("payments_user_idx").on(t.userId), index("payments_status_idx").on(t.status, t.createdAt)],
);

/**
 * Учёт расходов на ИИ (месячный лимит AI_MONTHLY_BUDGET_KZT). Без текста запроса и без данных ученика.
 * estimated = 1, если провайдер не вернул usage и токены посчитаны по длине текста.
 */
export const aiUsage = sqliteTable(
  "ai_usage",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    model: text("model").notNull(),
    promptTokens: integer("prompt_tokens").notNull(),
    completionTokens: integer("completion_tokens").notNull(),
    costKzt: real("cost_kzt").notNull(),
    estimated: integer("estimated", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [index("ai_usage_time_idx").on(t.createdAt)],
);

/**
 * План до ЕНТ: один на предмет. Дата и цель — то, что ученик ввёл сам.
 * Диагностика: либо пройдена (diagnosticDoneAt), либо пропущена (diagnosticSkippedAt).
 */
export const studyPlans = sqliteTable(
  "study_plans",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subjects.id),
    /** Дата ЕНТ по Алматы, yyyy-mm-dd */
    examDate: text("exam_date"),
    targetScore: integer("target_score"),
    diagnosticDoneAt: integer("diagnostic_done_at", { mode: "timestamp_ms" }),
    diagnosticSkippedAt: integer("diagnostic_skipped_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.subjectId] })],
);

/** «Задание на сегодня»: одна попытка plan на день (по Алматы). Выполнено — когда попытка закрыта. */
export const planDays = sqliteTable(
  "plan_days",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    subjectId: text("subject_id").notNull(),
    day: text("day").notNull(),
    attemptId: text("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.subjectId, t.day] }), index("plan_days_user_idx").on(t.userId)],
);

/** Код привязки Telegram родителя. Выдаёт ученик сам, после галочки согласия. В базе — только SHA-256. */
export const parentCodes = sqliteTable(
  "parent_codes",
  {
    codeHash: text("code_hash").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lang: text("lang", { enum: ["ru", "kz"] }).notNull(),
    consentAt: integer("consent_at", { mode: "timestamp_ms" }).notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("parent_codes_student_idx").on(t.studentId)],
);

/** Чат родителя, привязанный к ученику. Отчёт раз в неделю. Ни ответов, ни переписки здесь нет. */
export const parentLinks = sqliteTable(
  "parent_links",
  {
    chatId: text("chat_id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lang: text("lang", { enum: ["ru", "kz"] }).notNull(),
    consentAt: integer("consent_at", { mode: "timestamp_ms" }).notNull(),
    linkedAt: integer("linked_at", { mode: "timestamp_ms" }).notNull(),
    /** Дата (yyyy-mm-dd, Алматы) воскресенья, за которое отчёт уже ушёл: один отчёт в неделю */
    lastReportDay: text("last_report_day"),
  },
  (t) => [index("parent_links_student_idx").on(t.studentId)],
);
