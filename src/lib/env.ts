import { z } from "zod";

/** Минимальная длина ADMIN_TOKEN — единый порог для проверки env, админки и входа. */
export const ADMIN_TOKEN_MIN = 24;

/** Пустая строка в .env (KEY=) считается «не задано». */
const empty = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optStr = z.preprocess(empty, z.string().optional());

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).optional(),
    DATABASE_URL: optStr,
    DATABASE_AUTH_TOKEN: optStr,
    CONTENT_MIN_STATUS: z.preprocess(empty, z.enum(["draft", "reviewed", "published"]).optional()),
    ADMIN_TOKEN: z.preprocess(empty, z.string().min(ADMIN_TOKEN_MIN, `минимум ${ADMIN_TOKEN_MIN} символов`).optional()),
    /** 1 — сервер стоит за своим прокси (Caddy), который перезаписывает X-Forwarded-For. Иначе заголовку не верим. */
    TRUST_PROXY: z.preprocess(empty, z.enum(["0", "1"]).optional()),
    AI_API_KEY: optStr,
    AI_MODEL: optStr,
    AI_BASE_URL: z.preprocess(empty, z.url("нужен полный URL, например https://api.openai.com/v1").optional()),
    /** Почта — необязательна. Без ключа сброс пароля только через админку. */
    RESEND_API_KEY: optStr,
    RESEND_FROM: z.preprocess(
      empty,
      z
        .string()
        .regex(/^([^<>]+<)?[^\s@<>]+@[^\s@<>]+>?$/, "формат: noreply@domain или Имя <noreply@domain>")
        .optional(),
    ),
    /** Секрет для /api/cron/reminders (Authorization: Bearer). Пусто — маршрут закрыт. Минимум 24 символа. */
    CRON_SECRET: z.preprocess(empty, z.string().min(24, "минимум 24 символа").optional()),
    /** Telegram-бот (необязательно). Токен берётся у @BotFather; без него всё Telegram скрыто. Никогда не логируем. */
    TELEGRAM_BOT_TOKEN: z.preprocess(empty, z.string().regex(/^\d{5,}:[A-Za-z0-9_-]{30,}$/, "формат токена BotFather").optional()),
    /** 1 — входящие обновления приходят вебхуком (нужен публичный HTTPS). 0/пусто — опрос getUpdates из cron. */
    TELEGRAM_WEBHOOK: z.preprocess(empty, z.enum(["0", "1"]).optional()),
    TELEGRAM_WEBHOOK_SECRET: z.preprocess(empty, z.string().regex(/^[A-Za-z0-9_-]{16,256}$/, "A-Z, a-z, 0-9, _ и -, 16–256 символов").optional()),
    /** Публичный адрес сайта, для ссылок в письмах и в админке. */
    APP_URL: z.preprocess(empty, z.url("нужен полный URL, например https://ent.example.kz").optional()),
    /** Номер Kaspi, на который ученик переводит оплату. Без него оплата на сайте выключена. Формат +7XXXXXXXXXX. */
    KASPI_PHONE: z.preprocess(empty, z.string().regex(/^\+7\d{10}$/, "формат +7XXXXXXXXXX").optional()),
    /** Каталог чеков (вне public/). По умолчанию ./data/receipts, в Docker — /data/receipts. */
    RECEIPTS_DIR: optStr,
    /** Chat id администратора: сюда уходят сообщения об ошибках (нужен TELEGRAM_BOT_TOKEN). */
    ADMIN_TELEGRAM_CHAT_ID: z.preprocess(empty, z.string().regex(/^-?\d{5,20}$/, "числовой chat id").optional()),
    /** Месячный лимит расходов на ИИ в тенге. Пусто — без лимита. */
    AI_MONTHLY_BUDGET_KZT: z.preprocess(empty, z.coerce.number().nonnegative("не меньше 0").optional()),
    /** Цена 1 млн входных / выходных токенов модели, в тенге. Нужны, если задан лимит: иначе расходы не считаются. */
    AI_PRICE_INPUT_KZT_PER_MTOK: z.preprocess(empty, z.coerce.number().nonnegative().optional()),
    AI_PRICE_OUTPUT_KZT_PER_MTOK: z.preprocess(empty, z.coerce.number().nonnegative().optional()),
  })
  .superRefine((e, ctx) => {
    if (e.AI_MONTHLY_BUDGET_KZT !== undefined && (e.AI_PRICE_INPUT_KZT_PER_MTOK === undefined || e.AI_PRICE_OUTPUT_KZT_PER_MTOK === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["AI_MONTHLY_BUDGET_KZT"],
        message: "задан лимит — нужны AI_PRICE_INPUT_KZT_PER_MTOK и AI_PRICE_OUTPUT_KZT_PER_MTOK (цены модели)",
      });
    }
    if (e.RESEND_API_KEY && !e.RESEND_FROM) {
      ctx.addIssue({ code: "custom", path: ["RESEND_FROM"], message: "обязателен, если задан RESEND_API_KEY" });
    }
    if (e.TELEGRAM_WEBHOOK === "1" && !e.TELEGRAM_WEBHOOK_SECRET) {
      ctx.addIssue({ code: "custom", path: ["TELEGRAM_WEBHOOK_SECRET"], message: "обязателен, если TELEGRAM_WEBHOOK=1" });
    }
    if (e.TELEGRAM_WEBHOOK === "1" && !e.TELEGRAM_BOT_TOKEN) {
      ctx.addIssue({ code: "custom", path: ["TELEGRAM_BOT_TOKEN"], message: "обязателен, если TELEGRAM_WEBHOOK=1" });
    }
    if (e.RESEND_API_KEY && !e.APP_URL) {
      ctx.addIssue({ code: "custom", path: ["APP_URL"], message: "обязателен, если задан RESEND_API_KEY (нужен для ссылок в письмах)" });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Чистая проверка (без побочных эффектов) — удобно для тестов. */
export function parseEnv(source: Record<string, string | undefined>): { ok: true; env: Env } | { ok: false; errors: string[] } {
  const r = envSchema.safeParse(source);
  if (r.success) return { ok: true, env: r.data };
  return {
    ok: false,
    errors: r.error.issues.map((i) => `${i.path.join(".") || "env"}: ${i.message}`),
  };
}

let cached: Env | null = null;

/** Проверенные переменные окружения. При ошибке кидает понятное сообщение со списком проблем. */
export function getEnv(): Env {
  if (cached) return cached;
  const r = parseEnv(process.env as Record<string, string | undefined>);
  if (!r.ok) throw new Error(`Неверные переменные окружения (.env):\n  - ${r.errors.join("\n  - ")}`);
  cached = r.env;
  return cached;
}
