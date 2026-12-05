import Link from "next/link";
import { startAttempt } from "@/app/actions";
import { submitLead } from "@/app/school-actions";
import { Mascot } from "@/components/mascot";
import { PhoneDemo } from "@/components/phone-demo";
import { ProgressRing } from "@/components/progress-ring";
import { P_LESSONS, P_TASKS, plural, type Lang } from "@/lib/i18n";
import { getCourse } from "@/lib/school";
import { planCopy } from "@/lib/plan-copy";

/**
 * Витрина онлайн-школы для новых посетителей и родителей.
 * Главный образ — демо-телефон, который сам решает задачу и разбирает ловушку.
 * Только реальные факты о продукте: ни отзывов, ни выдуманных цифр.
 */
const C = {
  ru: {
    h1Lead: "Математика ЕНТ с куратором, который",
    h1Accent: "разбирает каждую ошибку",
    lead: "Онлайн-школа ENT Math AI: {n} по всем разделам профильной математики, задачи в формате ЕНТ, разбор ошибок сразу после ответа и куратор, который видит твой прогресс и ведёт до экзамена.",
    phoneLabel: "Пример: как решается задача",
    phone: { task: "Реши уравнение", equation: "log₂(x − 1) = 3", optA: "x = 8", optB: "x = 9", trap: "2³ = 8 — это x − 1, а не x. Не забудь прибавить 1.", win: "x − 1 = 8, значит x = 9. Верно!", plus: "+1" },
    tryFree: "Решить 10 задач бесплатно",
    apply: "Оставить заявку",
    noReg: "Без регистрации. Прогресс можно сохранить потом.",
    weekTitle: "Как проходит подготовка",
    week: [
      ["Диагностика", "Короткий тест в первый день. Куратор видит, какие темы просели, и не тратит твоё время на то, что ты уже знаешь."],
      ["План на неделю", "Куратор ставит домашки с дедлайном: какие уроки пройти и сколько задач решить."],
      ["Каждый день по 15 минут", "Конспект урока, разобранный пример и 10 задач. Цель дня и серия дней держат ритм."],
      ["Разбор ошибок", "Ошибся — сразу видишь решение и ловушку, можешь спросить ИИ, а потом решаешь 10 похожих задач. Сложное куратор разбирает на эфире."],
      ["Пробник и отчёт", "Пробник с таймером как на ЕНТ и прогноз балла. Куратор пишет тебе, что подтянуть дальше."],
    ],
    contentsTitle: "Что в курсе",
    contentsHint: "Каждый урок — конспект, разобранный пример, типичные ошибки и практика.",
    min: "мин",
    plansTitle: "Тарифы",
    plansNote: "Цены пилотного набора, в месяц. Первая неделя с куратором — бесплатно, потом выбираешь тариф.",
    month: "в месяц",
    choose: "Выбрать",
    parentsTitle: "Родителям",
    parents: [
      ["Видно, занимается ли ребёнок", "Куратор видит каждый день занятий, точность по темам и сданные домашки. Пропал на 3 дня — он напишет."],
      ["Честно про результат", "Мы не обещаем грант или конкретный балл. Мы даём систему: план, ежедневную практику и контроль."],
      ["Данные защищены", "Согласие родителя для учеников до 18 лет, данные можно удалить в один клик. Карты мы не храним."],
    ],
    faqTitle: "Вопросы",
    faq: [
      ["Чем вы отличаетесь от больших онлайн-школ?", "Мы занимаемся только математикой. Каждая ошибка разбирается сразу, а не на следующем уроке, и куратор ведёт небольшую группу. Поэтому и цена ниже."],
      ["Есть ли обучение на казахском?", "Да. Уроки, задачи и интерфейс — на казахском и русском, язык переключается в любой момент."],
      ["Нужен ли компьютер?", "Нет, всё сделано для телефона. Компьютер удобнее только для пробника."],
      ["А если ИИ объяснит неправильно?", "Верный ответ всегда берётся из нашего банка задач, ИИ его не придумывает. На любой задаче есть кнопка «Нашёл ошибку» — такие жалобы проверяет человек."],
      ["Как оплатить?", "Сейчас идёт пилотный набор: оставь заявку, менеджер напишет в WhatsApp, расскажет детали и пришлёт ссылку на оплату."],
    ],
    leadTitle: "Заявка на обучение",
    leadHint: "Менеджер напишет в WhatsApp в течение рабочего дня.",
    fName: "Имя ученика",
    fPhone: "Телефон (WhatsApp)",
    fGrade: "Класс",
    grades: { "9": "9 класс", "10": "10 класс", "11": "11 класс", graduate: "Уже окончил школу" },
    fPlan: "Тариф",
    unsure: "Пока не знаю",
    consent: "Согласен(на) на обработку имени и телефона для связи по",
    privacy: "Политике конфиденциальности",
    send: "Отправить заявку",
    sent: "Заявка отправлена. Менеджер напишет в WhatsApp.",
    error: "Проверь имя и номер: нужен казахстанский мобильный, например +7 701 123 45 67.",
  },
  kz: {
    h1Lead: "Әр қатеңді талдайтын",
    h1Accent: "кураторымен ҰБТ математикасы",
    lead: "ENT Math AI онлайн-мектебі: бейіндік математиканың барлық бөлімдері бойынша {n}, ҰБТ форматындағы есептер, жауаптан кейін бірден қатені талдау және прогресіңді көріп, емтиханға дейін жетелейтін куратор.",
    phoneLabel: "Мысал: есеп қалай шешіледі",
    phone: { task: "Теңдеуді шешіңіз", equation: "log₂(x − 1) = 3", optA: "x = 8", optB: "x = 9", trap: "2³ = 8 — бұл x − 1, x емес. 1-ді қосуды ұмытпа.", win: "x − 1 = 8, демек x = 9. Дұрыс!", plus: "+1" },
    tryFree: "10 есепті тегін шешу",
    apply: "Өтінім қалдыру",
    noReg: "Тіркелусіз. Прогресті кейін сақтауға болады.",
    weekTitle: "Дайындық қалай өтеді",
    week: [
      ["Диагностика", "Бірінші күні қысқа тест. Куратор қай тақырыптар әлсіз екенін көреді және сен білетін нәрсеге уақытыңды жұмсамайды."],
      ["Апталық жоспар", "Куратор мерзімі бар үй тапсырмасын береді: қай сабақтарды өту және қанша есеп шығару керек."],
      ["Күн сайын 15 минут", "Сабақ конспектісі, талданған мысал және 10 есеп. Күнделікті мақсат пен күндер сериясы ырғақты ұстайды."],
      ["Қателерді талдау", "Қателестің бе — шешімі мен тұзағын бірден көресің, ЖИ-ден сұрай аласың, содан кейін 10 ұқсас есеп шығарасың. Күрделісін куратор эфирде талдайды."],
      ["Сынақ және есеп", "ҰБТ-дағыдай таймері бар сынақ және балл болжамы. Куратор әрі қарай нені жақсарту керегін жазады."],
    ],
    contentsTitle: "Курста не бар",
    contentsHint: "Әр сабақ — конспект, талданған мысал, жиі қателер және практика.",
    min: "мин",
    plansTitle: "Тарифтер",
    plansNote: "Пилоттық топтың бағалары, айына. Куратормен бірінші апта — тегін, кейін тариф таңдайсың.",
    month: "айына",
    choose: "Таңдау",
    parentsTitle: "Ата-аналарға",
    parents: [
      ["Баланың оқып жүргені көрінеді", "Куратор әр сабақ күнін, тақырыптар бойынша дәлдікті және тапсырылған үй жұмыстарын көреді. 3 күн жоғалса — ол жазады."],
      ["Нәтиже туралы шынын айтамыз", "Біз грант немесе нақты балл уәде етпейміз. Біз жүйе береміз: жоспар, күнделікті практика және бақылау."],
      ["Деректер қорғалған", "18 жасқа толмаған оқушылар үшін ата-ана келісімі, деректерді бір батырмамен жоюға болады. Карталарды сақтамаймыз."],
    ],
    faqTitle: "Сұрақтар",
    faq: [
      ["Үлкен онлайн-мектептерден айырмашылығыңыз неде?", "Біз тек математикамен айналысамыз. Әр қате келесі сабақта емес, бірден талданады, ал куратор шағын топты жүргізеді. Сондықтан бағасы да төмен."],
      ["Қазақ тілінде оқыту бар ма?", "Иә. Сабақтар, есептер және интерфейс қазақ және орыс тілдерінде, тілді кез келген уақытта ауыстыруға болады."],
      ["Компьютер керек пе?", "Жоқ, бәрі телефонға арналған. Компьютер тек сынаққа ыңғайлырақ."],
      ["ЖИ қате түсіндірсе ше?", "Дұрыс жауап әрқашан біздің есептер банкінен алынады, оны ЖИ ойлап таппайды. Әр есепте «Қате таптым» батырмасы бар — мұндай шағымдарды адам тексереді."],
      ["Қалай төлеймін?", "Қазір пилоттық топқа қабылдау жүріп жатыр: өтінім қалдыр, менеджер WhatsApp-қа жазып, толығырақ айтады және төлем сілтемесін жібереді."],
    ],
    leadTitle: "Оқуға өтінім",
    leadHint: "Менеджер жұмыс күні ішінде WhatsApp-қа жазады.",
    fName: "Оқушының аты",
    fPhone: "Телефон (WhatsApp)",
    fGrade: "Сынып",
    grades: { "9": "9-сынып", "10": "10-сынып", "11": "11-сынып", graduate: "Мектепті бітірдім" },
    fPlan: "Тариф",
    unsure: "Әзірге білмеймін",
    consent: "Байланыс үшін аты мен телефонды өңдеуге келісемін:",
    privacy: "Құпиялылық саясаты",
    send: "Өтінімді жіберу",
    sent: "Өтінім жіберілді. Менеджер WhatsApp-қа жазады.",
    error: "Аты мен нөмірді тексер: қазақстандық ұялы нөмір керек, мысалы +7 701 123 45 67.",
  },
} as const;

/** Декоративные мини-визуалы бенто: без подписей и цифр, только формы и цвета токенов. */
function BarsVisual() {
  return (
    <div className="flex h-16 items-end gap-2" aria-hidden>
      {[40, 70, 52, 86, 62].map((h, i) => (
        <span key={i} className={`w-full rounded-md ${i === 3 ? "bg-law" : "bg-rule"}`} style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}

function WeekVisual() {
  return (
    <div className="grid grid-cols-7 gap-1.5" aria-hidden>
      {[1, 1, 1, 0, 1, 1, 0].map((on, i) => (
        <span key={i} className={`h-8 rounded-lg ${on ? "bg-law" : "bg-rule"}`} />
      ))}
    </div>
  );
}

function StruckVisual() {
  return (
    <div className="space-y-1 font-serif text-lg" aria-hidden>
      <p className="text-bad line-through">2³ = 8</p>
      <p className="font-bold text-law">x − 1 = 8</p>
    </div>
  );
}

function GaugeVisual() {
  return (
    <div className="relative h-3 overflow-hidden rounded-full bg-rule" aria-hidden>
      <span className="absolute inset-y-0 left-0 w-[70%] rounded-full bg-law" />
    </div>
  );
}

export async function SchoolLanding({ lang, leadState, plan }: { lang: Lang; leadState?: "sent" | "error"; plan?: string }) {
  const c = C[lang];
  const [course] = await getCourse(null, lang);
  const plans = planCopy(lang);
  const lessonCount = course.sections.reduce((n, sec) => n + sec.lessons.length, 0);
  const phone = c.phone;
  const weekVisuals = [<BarsVisual key="b" />, <WeekVisual key="w" />, null, <StruckVisual key="s" />, <GaugeVisual key="g" />];
  // Размер карточек бенто: первые две широкие, три ниже — в 6-колоночной сетке на компьютере
  const weekSpan = ["md:col-span-3", "md:col-span-3", "md:col-span-2", "md:col-span-2", "md:col-span-2"];

  return (
    <main data-wide className="mx-auto max-w-5xl px-4">
      {/* Обложка: заголовок слева, демо-телефон справа */}
      <section className="rise mt-4 grid items-center gap-8 md:grid-cols-[1.05fr_1fr] md:gap-10">
        <div>
          <h1 className="font-serif text-[2.15rem] leading-[1.1] font-bold tracking-tight text-balance sm:text-5xl">
            {c.h1Lead} <span className="text-law">{c.h1Accent}</span>
          </h1>
          <p className="mt-5 max-w-[56ch] text-lg leading-8 text-ink-soft">{c.lead.replace("{n}", `${lessonCount} ${plural(lang, lessonCount, P_LESSONS)}`)}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <form action={startAttempt}>
              <input type="hidden" name="mode" value="mixed" />
              <button className="btn btn-primary press w-full sm:w-auto">{c.tryFree}</button>
            </form>
            <a href="#lead" className="btn btn-quiet press">
              {c.apply}
            </a>
          </div>
          <p className="mt-3 text-sm text-muted">{c.noReg}</p>
        </div>
        <PhoneDemo copy={{ label: c.phoneLabel, ...phone }} />
      </section>

      {/* Как это работает — бенто-сетка разного размера, без нумерации */}
      <section className="rise mt-20" style={{ animationDelay: "120ms" }}>
        <h2 className="font-serif text-3xl font-bold tracking-tight">{c.weekTitle}</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-6">
          {c.week.map(([title, body], i) => (
            <article key={title} className={`card flex flex-col p-5 ${weekSpan[i]}`}>
              {weekVisuals[i] ?? (i === 2 ? <div className="flex justify-start"><ProgressRing value={0.6} size={72} /></div> : null)}
              <h3 className="mt-4 font-bold tracking-tight">{title}</h3>
              <p className="mt-1.5 text-[0.95rem] leading-relaxed text-ink-soft">{body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Что в курсе — разделы раскрываются, счётчик уроков из данных курса */}
      <section className="rise mt-20 grid gap-8 md:grid-cols-[1fr_1.4fr]" style={{ animationDelay: "160ms" }}>
        <div>
          <h2 className="font-serif text-3xl font-bold tracking-tight">{c.contentsTitle}</h2>
          <p className="mt-3 max-w-[40ch] leading-relaxed text-ink-soft">{c.contentsHint}</p>
        </div>
        <div className="space-y-3">
          {course.sections.map((sec, si) => (
            <details key={sec.name} open={si === 0} className="group rounded-2xl border border-rule bg-sheet">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
                <span className="font-serif text-lg font-bold tracking-tight">{sec.name}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="rounded-full bg-law-tint px-2.5 py-0.5 text-xs font-semibold text-law tabular-nums">
                    {sec.lessons.length} {plural(lang, sec.lessons.length, P_LESSONS)}
                  </span>
                  <span className="text-xl text-muted transition-transform group-open:rotate-45" aria-hidden>+</span>
                </span>
              </summary>
              <ul className="px-4 pb-3">
                {sec.lessons.map((l) => (
                  <li key={l.topicId} className="flex items-baseline gap-2 border-b border-dotted border-rule py-2 last:border-b-0">
                    <span className="min-w-0">{l.name}</span>
                    <span className="flex-1" aria-hidden />
                    <span className="shrink-0 text-sm text-muted tabular-nums">
                      {l.minutes} {c.min}, {l.mastery.total} {plural(lang, l.mastery.total, P_TASKS)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>

      {/* Тарифы: основной (pro) — мятной карточкой */}
      <section className="rise mt-20" id="plans" style={{ animationDelay: "200ms" }}>
        <h2 className="font-serif text-3xl font-bold tracking-tight">{c.plansTitle}</h2>
        <p className="mt-2 max-w-[60ch] text-ink-soft">{c.plansNote}</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3 md:items-stretch">
          {plans.map((p) => {
            const main = p.id === "pro";
            return (
              <div key={p.id} className={`flex flex-col rounded-[24px] p-5 ${main ? "bg-law text-on-accent" : "card"}`}>
                <h3 className="font-serif text-xl font-bold tracking-tight">{p.name}</h3>
                <p className={`mt-1 text-sm ${main ? "" : "text-muted"}`}>{p.who}</p>
                <p className="mt-4">
                  <span className="font-serif text-4xl font-bold tracking-tight tabular-nums">{p.price}</span>
                  <span className={`ml-1.5 text-sm ${main ? "" : "text-muted"}`}>{c.month}</span>
                </p>
                <ul className="mt-4 flex-1 space-y-2">
                  {p.items.map((it) => (
                    <li key={it} className="flex gap-2.5 leading-snug">
                      <svg viewBox="0 0 20 20" className={`mt-0.5 h-5 w-5 shrink-0 ${main ? "text-on-accent" : "text-good"}`} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                        <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      {it}
                    </li>
                  ))}
                </ul>
                {p.leadOnly && <p className={`mt-4 text-sm leading-snug ${main ? "" : "text-muted"}`}>{p.leadOnly}</p>}
                <a href={`/school?plan=${p.id}#lead`} className={`btn press mt-5 w-full ${main ? "bg-sheet text-ink hover:bg-paper" : "btn-quiet"}`}>
                  {c.choose}
                </a>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rise mt-20 grid gap-8 md:grid-cols-[1fr_1.4fr]" style={{ animationDelay: "240ms" }}>
        <h2 className="font-serif text-3xl font-bold tracking-tight">{c.parentsTitle}</h2>
        <dl className="space-y-5">
          {c.parents.map(([q, a]) => (
            <div key={q}>
              <dt className="font-bold tracking-tight">{q}</dt>
              <dd className="mt-1 leading-relaxed text-ink-soft">{a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rise mt-20 grid gap-8 md:grid-cols-[1fr_1.4fr]" style={{ animationDelay: "280ms" }}>
        <h2 className="font-serif text-3xl font-bold tracking-tight">{c.faqTitle}</h2>
        <div className="divide-y divide-rule border-y border-rule">
          {c.faq.map(([q, a]) => (
            <details key={q} className="group py-1">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-2 font-semibold">
                {q}
                <span className="text-xl text-muted transition-transform group-open:rotate-45" aria-hidden>
                  +
                </span>
              </summary>
              <p className="pb-4 leading-relaxed text-ink-soft">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Заявка — карточка с маскотом: он радуется, когда заявка ушла */}
      <section id="lead" className="rise card mt-20 scroll-mt-6 p-5 sm:p-8" style={{ animationDelay: "320ms" }}>
        <div className="grid gap-8 md:grid-cols-[1fr_1.2fr]">
          <div>
            <Mascot mood={leadState === "sent" ? "happy" : "idle"} size={72} />
            <h2 className="mt-3 font-serif text-3xl font-bold tracking-tight">{c.leadTitle}</h2>
            <p className="mt-3 leading-relaxed text-ink-soft">{c.leadHint}</p>
          </div>
          {leadState === "sent" ? (
            <p className="self-center rounded-2xl bg-law-tint p-5 font-serif text-2xl font-bold text-law" role="status">
              {c.sent}
            </p>
          ) : (
            <form action={submitLead} className="space-y-4 rounded-2xl bg-sheet-2 p-4 sm:p-5">
              <label className="block">
                <span className="label">{c.fName}</span>
                <input name="name" required minLength={2} maxLength={60} autoComplete="name" className="field" />
              </label>
              <label className="block">
                <span className="label">{c.fPhone}</span>
                <input name="phone" type="tel" required inputMode="tel" autoComplete="tel" placeholder="+7 7__ ___ __ __" className="field" />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label">{c.fGrade}</span>
                  <select name="grade" required defaultValue="11" className="field">
                    {Object.entries(c.grades).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="label">{c.fPlan}</span>
                  <PlanSelect lang={lang} selected={plan} />
                </label>
              </div>
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" name="consent" required className="mt-0.5 h-5 w-5 shrink-0 accent-law" />
                <span>
                  {c.consent}{" "}
                  <Link href="/privacy" className="underline underline-offset-4">
                    {c.privacy}
                  </Link>
                </span>
              </label>
              {leadState === "error" && (
                <p className="rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
                  {c.error}
                </p>
              )}
              <button className="btn btn-primary press w-full">{c.send}</button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

function PlanSelect({ lang, selected }: { lang: Lang; selected?: string }) {
  const c = C[lang];
  const plans = planCopy(lang);
  const value = plans.some((p) => p.id === selected) ? selected : "unsure";
  return (
    <select name="plan" defaultValue={value} className="field">
      <option value="unsure">{c.unsure}</option>
      {plans.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}, {p.price}
        </option>
      ))}
    </select>
  );
}
