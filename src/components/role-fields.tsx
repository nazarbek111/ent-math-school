"use client";

import { useState } from "react";

interface Labels {
  role: string;
  student: string;
  curator: string;
  code: string;
  adult: string;
  yes: string;
  no: string;
  parent: string;
  invite: string;
  inviteHint: string;
}

/** Роль и возраст: поле кода куратора — только ученику, согласие родителя — только до 18. */
export function RoleFields({ labels }: { labels: Labels }) {
  const [role, setRole] = useState<"student" | "curator">("student");
  const [adult, setAdult] = useState<"yes" | "no">("no");

  const pill = (active: boolean) =>
    `flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-xl border-[1.5px] px-3 text-sm font-semibold ${
      active ? "border-law bg-law-tint text-law" : "border-rule bg-sheet text-ink-soft"
    }`;

  return (
    <>
      <fieldset>
        <legend className="label">{labels.role}</legend>
        <div className="flex gap-2">
          {(["student", "curator"] as const).map((r) => (
            <label key={r} className={pill(role === r)}>
              <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} className="sr-only" />
              {labels[r]}
            </label>
          ))}
        </div>
      </fieldset>

      {role === "student" && (
        <label className="block">
          <span className="label">{labels.code}</span>
          <input name="curatorCode" autoComplete="off" maxLength={20} className="field uppercase" placeholder="K7P2QX" />
        </label>
      )}

      {role === "curator" && (
        <label className="block">
          <span className="label">{labels.invite}</span>
          <input name="inviteCode" required autoComplete="off" maxLength={20} className="field uppercase" placeholder="ABCDE-FGHJK" />
          <span className="mt-1 block text-sm text-ink-soft">{labels.inviteHint}</span>
        </label>
      )}

      {/* Вопрос про возраст — компактный сегмент-контрол: одна дорожка, активный сегмент залит фиолетовым. Не похож на карточки роли. */}
      <fieldset>
        <legend className="label">{labels.adult}</legend>
        <div className="inline-flex rounded-xl bg-sheet-2 p-1">
          {(["yes", "no"] as const).map((a) => (
            <label
              key={a}
              className={`relative grid min-h-10 min-w-20 cursor-pointer place-items-center rounded-lg px-4 text-sm font-semibold transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-law ${
                adult === a ? "bg-law text-on-accent" : "text-ink-soft hover:text-ink"
              }`}
            >
              <input name="adult" type="radio" value={a} checked={adult === a} onChange={() => setAdult(a)} className="sr-only" />
              {labels[a]}
            </label>
          ))}
        </div>
      </fieldset>

      {adult === "no" && (
        <label className="flex items-start gap-3 text-sm">
          <input name="parentConsent" type="checkbox" required className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{labels.parent}</span>
        </label>
      )}
    </>
  );
}
