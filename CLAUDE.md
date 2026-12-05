# Заметки для AI-ассистентов

- Next.js 16 (App Router). API отличается от старых версий: `params` — Promise, middleware называется `proxy.ts`. Перед изменениями читай `node_modules/next/dist/docs/`.
- База: Drizzle ORM + libSQL (SQLite). Схема — `src/lib/db/schema.ts`, после изменений `npm run db:push`.
- Задачи — только в `content/questions/*.json`, уроки — `content/lessons.json`, формулы — `content/formulas.json`, проверка `npm run content:check`. Каждое решение проверь вычислением. Новые задачи — всегда `status: "draft"`.
- Кто на сайте — `getCurrentUser()` / `getUserId()` из `request-context.ts` (сессия → аккаунт, иначе гость). Куратор видит только учеников с `curatorId` = его id.
- ИИ (`src/lib/ai.ts`): верный ответ только из банка задач; в промпт не отправлять имя, email и другие персональные данные.
- Правильные ответы никогда не отдавать клиенту до ответа пользователя (см. `getAttemptView`).
- UI-тексты — в `src/lib/i18n.ts`, всегда на двух языках (kz и ru). Цвета — токены в `src/app/globals.css` (`good`/`bad`, а не `right`/`wrong` — `text-right` занят выравниванием).
- После изменений: `npm run lint && npm test && npm run build`.
- Пробник (`mode: "exam"`): ответы приходят пачкой в `/api/attempts/[id]/finish`, поштучная проверка запрещена (`exam_mode`). Не ломай это — иначе пробник превращается в тренировку.
- Тёмная тема: цвета — CSS-переменные в `:root` и `[data-theme="dark"]` (globals.css), Tailwind берёт их через `@theme inline`. Новые цвета добавляй в обе темы.
- Русские числа: `plural()` из `i18n.ts` (1 день / 2 дня / 5 дней).
- Серверные действия, которые меняют данные, вызывают `fresh()` (revalidatePath) перед redirect — иначе при redirect на тот же адрес экран не обновится.
- Все даты, которые вводит куратор, — по Алматы (`almatyDate` в `school-rules.ts`), показ — `formatDate`/`formatDateTime` из `i18n.ts`.
- Визуальный образ — «Pulse»: тёмная тема по умолчанию (`:root` в globals.css), светлая — опция (`[data-theme="light"]`). Акцент — мятный `law` (кнопки, активные пункты, прогресс), ошибки — `bad`, токены не заменять новыми цветами. Заголовки — Space Grotesk (класс `font-serif`, это имя переменной, не Serif), текст — Inter (`font-sans`). Маскот «Сигма» (`components/mascot.tsx`) реагирует на результат и пустые состояния. Анимации (`.rise`, `.shake`, `.float-up`, `.confetti-bit`, кольца) только под `prefers-reduced-motion: no-preference`. Тетради в клетку и красной ручки в проекте нет: не возвращать `.graph-paper`, `.notebook-margin`, `.pen-note`. Не добавлять отзывы и цифры, которых нет на самом деле.
