import { achievements } from "@/lib/achievements";
import { t, type DictKey, type Lang } from "@/lib/i18n";
import { PROFILE_SUBJECT } from "@/lib/practice";
import { getExamHistory, getUserStats } from "@/lib/stats";
import { planState } from "@/lib/study-plan";
import { Mascot } from "./mascot";

/** Достижения в профиле: открытые — мятные значки (появляются по очереди), закрытые — серые с кольцом прогресса. */
export async function AchievementsCard({ lang, userId }: { lang: Lang; userId: string }) {
  const [stats, exams, plan] = await Promise.all([getUserStats(userId, 1), getExamHistory(userId, lang), planState(userId, PROFILE_SUBJECT)]);
  const profileExams = exams.filter((e) => e.subjectId === PROFILE_SUBJECT);
  const list = achievements({
    totalAnswered: stats.totalAnswered,
    totalCorrect: stats.totalCorrect,
    streak: stats.streak,
    diagnosticDone: plan.diagnostic === "done",
    examsFinished: exams.length,
    bestProfileExam: profileExams.length ? Math.max(...profileExams.map((e) => e.points)) : null,
  });
  const open = list.filter((a) => a.unlocked).length;
  const R = 26;
  const LEN = 2 * Math.PI * R;
  return (
    <section id="achievements" className="card mt-5 p-4" aria-labelledby="ach-title">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="ach-title" className="font-serif text-xl font-bold">{t(lang, "achTitle")}</h2>
          <p className="text-sm text-muted">{t(lang, "achCount", { n: open, total: list.length })}</p>
        </div>
        <Mascot mood={open > 0 ? "happy" : "idle"} size={48} />
      </div>
      <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
        {list.map((a, i) => (
          <li key={a.id} className="flex flex-col items-center text-center">
            <span className="relative grid h-[68px] w-[68px] place-items-center">
              {a.unlocked ? (
                <span
                  className="unlock grid h-[60px] w-[60px] place-items-center rounded-[22px] bg-law font-serif text-lg font-bold text-on-accent"
                  style={{ animationDelay: `${i * 70}ms` }}
                >
                  {a.badge}
                </span>
              ) : (
                <>
                  <svg viewBox="0 0 68 68" className="absolute inset-0 -rotate-90" aria-hidden>
                    <circle cx="34" cy="34" r={R} fill="none" stroke="var(--rule)" strokeWidth="5" />
                    {a.progress > 0 && (
                      <circle cx="34" cy="34" r={R} fill="none" stroke="var(--law)" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${a.progress * LEN} ${LEN}`} />
                    )}
                  </svg>
                  <span className="font-serif text-base font-bold text-muted">{a.badge}</span>
                </>
              )}
            </span>
            <span className={`mt-1.5 text-[0.8rem] leading-tight font-semibold ${a.unlocked ? "" : "text-ink-soft"}`}>{t(lang, `ach_${a.id}` as DictKey)}</span>
            <span className="text-[0.72rem] leading-tight text-muted">
              {a.unlocked || a.need === 1 ? t(lang, `ach_${a.id}_d` as DictKey) : `${a.have} / ${a.need}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
