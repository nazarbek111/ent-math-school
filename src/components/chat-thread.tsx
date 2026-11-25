import { sendMessageAction } from "@/app/school-actions";
import { formatDateTime, t, type DictKey, type Lang } from "@/lib/i18n";
import type { ChatMessage } from "@/lib/school";

const ERRORS: Record<string, DictKey> = { empty: "chatErr", rate: "chatRate", nocurator: "chatNoCurator" };

/**
 * Переписка куратора и ученика. Сообщения куратора ученик видит красной ручкой — как пометку в тетради.
 * studentId передаём только куратору: по нему сервер проверит, что ученик его.
 */
export function ChatThread({
  lang,
  viewer,
  messages,
  studentId,
  sent,
  error,
}: {
  lang: Lang;
  viewer: "student" | "curator";
  messages: ChatMessage[];
  studentId?: string;
  sent: boolean;
  error?: string | string[];
}) {
  const code = Array.isArray(error) ? error[0] : error;
  const errKey = code ? (ERRORS[code] ?? null) : null;
  return (
    <section id="chat" className="scroll-mt-6">
      <h2 className="font-serif text-xl font-semibold">{t(lang, "chatTitle")}</h2>

      {messages.length === 0 ? (
        <p className="mt-2 text-ink-soft">{t(lang, "chatEmpty")}</p>
      ) : (
        <ul className="graph-paper notebook-margin mt-3 space-y-4 overflow-hidden rounded-2xl border border-rule py-4 pr-4 pl-16">
          {messages.map((m) => {
            const pen = !m.mine && viewer === "student";
            return (
              <li key={m.id} className={m.mine ? "flex flex-col items-end" : "flex flex-col items-start"}>
                {pen ? (
                  <p className="pen-note max-w-full text-[1.3rem] whitespace-pre-line">{m.text}</p>
                ) : (
                  <p
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed whitespace-pre-line ${
                      m.mine ? "bg-paper text-ink" : "border border-rule bg-sheet text-ink"
                    }`}
                  >
                    {m.text}
                  </p>
                )}
                <p className="mt-1 text-xs text-muted">
                  {formatDateTime(m.at, lang)}
                  {m.mine && `, ${t(lang, m.read ? "chatMsgRead" : "chatMsgUnread")}`}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      <form action={sendMessageAction} className="mt-4 space-y-3">
        {studentId && <input type="hidden" name="studentId" value={studentId} />}
        <label className="block">
          <span className="sr-only">{t(lang, "chatPh")}</span>
          <textarea name="text" required maxLength={1000} rows={3} className="field h-auto py-3" placeholder={t(lang, "chatPh")} />
        </label>
        {sent && <p className="text-sm text-good" role="status">{t(lang, "chatSent")}</p>}
        {errKey && (
          <p className="text-sm text-bad" role="alert">
            {t(lang, errKey)}
          </p>
        )}
        <button className="btn btn-primary w-full sm:w-auto">{t(lang, "chatSend")}</button>
      </form>
    </section>
  );
}
