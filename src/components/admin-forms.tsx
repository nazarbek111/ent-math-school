"use client";

import { useActionState, useState } from "react";
import { createInviteAction, createResetLinkAction, type InviteState, type ResetState } from "@/app/admin-actions";
import { formatDateTime } from "@/lib/i18n";

/** Инвайт куратора. Код показывается один раз — после перезагрузки его уже не увидеть. */
export function InviteForm() {
  const [state, action, pending] = useActionState<InviteState, FormData>(createInviteAction, null);
  return (
    <div>
      <form action={action}>
        <button className="btn btn-primary min-h-11 text-sm" disabled={pending}>
          Создать инвайт куратора (7 дней)
        </button>
      </form>
      {state?.code && (
        <div className="mt-3 rounded-xl border-2 border-law bg-sheet px-4 py-3">
          <p className="text-sm text-muted">Код — покажется один раз. Передай его куратору лично:</p>
          <code className="mt-1 block font-serif text-2xl font-bold tracking-[0.12em] text-law tabular-nums">{state.code}</code>
          {state.expiresAt && <p className="mt-1 text-sm text-muted">Действует до {formatDateTime(Date.parse(state.expiresAt), "ru")}</p>}
        </div>
      )}
      {state?.error && <p className="mt-2 text-sm text-bad">{state.error}</p>}
    </div>
  );
}

/** Ссылка сброса пароля для тех, у кого не подключена почта. Ссылка действует 30 минут. */
export function ResetForm() {
  const [state, action, pending] = useActionState<ResetState, FormData>(createResetLinkAction, null);
  const [copied, setCopied] = useState(false);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div>
      <form action={action} className="flex flex-wrap gap-2">
        <input name="email" type="email" required placeholder="email ученика или куратора" className="field min-w-0 flex-1 basis-56" />
        <button className="btn btn-primary min-h-11 text-sm" disabled={pending}>
          Сделать ссылку
        </button>
      </form>
      {state?.link && (
        <div className="mt-3 rounded-xl border-2 border-law bg-sheet px-4 py-3">
          <p className="text-sm text-muted">Ссылка для {state.email}, действует 30 минут, одноразовая:</p>
          <p className="mt-1 break-all font-mono text-sm">{state.link}</p>
          <button type="button" onClick={() => copy(state.link!)} className="btn btn-quiet mt-2 min-h-10 text-sm">
            {copied ? "Скопировано" : "Скопировать"}
          </button>
        </div>
      )}
      {state?.error && <p className="mt-2 text-sm text-bad">{state.error}</p>}
    </div>
  );
}
