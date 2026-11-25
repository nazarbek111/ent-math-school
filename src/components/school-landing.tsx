import Link from "next/link";
import { startAttempt } from "@/app/actions";
import { submitLead } from "@/app/school-actions";
import { P_TASKS, plural, type Lang } from "@/lib/i18n";
import { getCourse } from "@/lib/school";
import { formatPriceKzt, PLAN_PRICES_KZT } from "@/lib/plans";

/**
 * Витрина онлайн-школы для новых посетителей и родителей.
 * Главный образ — страница тетради в клетку с решением и пометками красной ручкой куратора.
 * Только реальные факты о продукте: ни отзывов, ни выдуманных цифр.
 */
const C = {
  ru: {
    h1: "Математика ЕНТ с куратором, который разбирает каждую ошибку",
    lead: "Онлайн-школа ENT Math AI: уроки по 10 темам профильной математики, задачи в формате ЕНТ, разбор ошибок сразу после ответа и куратор, который видит твой прогресс и ведёт до экзамена.",
    tryFree: "Решить 10 задач бесплатно",
    apply: "Оставить заявку",
    noReg: "Без регистрации. Прогресс можно сохранить потом.",
    sheetTask: "Решите уравнение",
    sheetNote1: "ОДЗ! x > 3",
    sheetNote2: "Почти. Корень −5 не подходит — проверь ОДЗ в начале.",
    sheetSign: "куратор",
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
    plans: [
      {
        id: "starter",
        name: "Самостоятельно",
        price: formatPriceKzt(PLAN_PRICES_KZT.starter),
        who: "Для тех, кто умеет заниматься сам",
        items: ["Все уроки и задачи курса", "Разбор ошибок с ИИ", "Справочник формул", "Пробники с прогнозом балла"],
      },
      {
        id: "pro",
        name: "С куратором",
        price: formatPriceKzt(PLAN_PRICES_KZT.pro),
        who: "Основной формат школы",
        items: ["Всё из «Самостоятельно»", "Личный куратор и план на неделю", "Домашки с проверкой", "Еженедельные эфиры с разбором", "Рейтинг группы"],
      },
      {
        id: "vip",
        name: "Мини-группа",
        price: formatPriceKzt(PLAN_PRICES_KZT.vip),
        who: "Если нужен максимум внимания",
        items: ["Всё из «С куратором»", "Занятия с учителем в группе до 8 человек", "Индивидуальный план", "Звонок родителям раз в месяц"],
      },
    ],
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
    h1: "Әр қатеңді талдайтын кураторымен ҰБТ математикасы",
    lead: "ENT Math AI онлайн-мектебі: бейіндік математиканың 10 тақырыбы бойынша сабақтар, ҰБТ форматындағы есептер, жауаптан кейін бірден қатені талдау және прогресіңді көріп, емтиханға дейін жетелейтін куратор.",
    tryFree: "10 есепті тегін шешу",
    apply: "Өтінім қалдыру",
    noReg: "Тіркелусіз. Прогресті кейін сақтауға болады.",
    sheetTask: "Теңдеуді шешіңіз",
    sheetNote1: "Шектеу! x > 3",
    sheetNote2: "Дерлік. −5 түбірі сәйкес келмейді — шектеуді басында тексер.",
    sheetSign: "куратор",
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
    plans: [
      {
        id: "starter",
        name: "Өз бетімен",
        price: formatPriceKzt(PLAN_PRICES_KZT.starter),
        who: "Өз бетімен оқи алатындарға",
        items: ["Курстың барлық сабақтары мен есептері", "Қателерді ЖИ-мен талдау", "Формулалар анықтамалығы", "Балл болжамы бар сынақтар"],
      },
      {
        id: "pro",
        name: "Кураторымен",
        price: formatPriceKzt(PLAN_PRICES_KZT.pro),
        who: "Мектептің негізгі форматы",
        items: ["«Өз бетімен» тарифіндегінің бәрі", "Жеке куратор және апталық жоспар", "Тексерілетін үй тапсырмалары", "Апта сайынғы талдау эфирлері", "Топ рейтингі"],
      },
      {
        id: "vip",
        name: "Шағын топ",
        price: formatPriceKzt(PLAN_PRICES_KZT.vip),
        who: "Барынша көп назар керек болса",
        items: ["«Кураторымен» тарифіндегінің бәрі", "8 адамға дейінгі топта мұғаліммен сабақ", "Жеке жоспар", "Айына бір рет ата-анаға қоңырау"],
      },
    ],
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

/** Страница тетради: решение логарифмического уравнения с пометками куратора. */
function NotebookSheet({ lang }: { lang: Lang }) {
  const c = C[lang];
  return (
    <figure className="graph-paper notebook-margin relative overflow-hidden rounded-2xl border border-rule shadow-[0_1px_0_var(--rule),0_12px_32px_-20px_rgba(26,34,51,0.35)]">
      <div className="py-5 pr-4 pl-16 font-serif text-[1.05rem] leading-[40px] sm:text-lg">
        <p className="text-sm text-muted">{c.sheetTask}:</p>
        <p className="font-semibold">log₂(x + 3) + log₂(x − 3) = 4</p>
        <p className="relative">
          (x + 3)(x − 3) = 2⁴
          <span className="pen-note absolute top-[-6px] right-0 rotate-[-4deg] text-[1.35rem] sm:right-2">{c.sheetNote1}</span>
        </p>
        <p>x² − 9 = 16</p>
        <p>x² = 25</p>
        <p>
          x = 5, <span className="pen-strike">x = −5</span>
        </p>
        <p className="flex items-center gap-2 font-semibold">
          {lang === "kz" ? "Жауабы" : "Ответ"}: 5
          <svg viewBox="0 0 40 28" className="draw-check h-7 w-10 text-pen" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3 15 L14 25 L37 3" />
          </svg>
        </p>
      </div>
      <figcaption className="pen-note border-t border-dashed border-[var(--margin-line)] px-5 pt-3 pb-4 pl-16 text-[1.3rem]">
        {c.sheetNote2}
        <span className="mt-1 block text-right text-base opacity-80">— {c.sheetSign}</span>
      </figcaption>
    </figure>
  );
}

export async function SchoolLanding({ lang, leadState, plan }: { lang: Lang; leadState?: "sent" | "error"; plan?: string }) {
  const c = C[lang];
  const [course] = await getCourse(null, lang);

  return (
    <main data-wide className="mx-auto max-w-5xl px-4">
      {/* Обложка: заголовок слева, тетрадь справа */}
      <section className="mt-4 grid items-center gap-8 md:grid-cols-[1.05fr_1fr] md:gap-10">
        <div>
          <h1 className="font-serif text-[2.15rem] leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">{c.h1}</h1>
          <p className="mt-5 max-w-[56ch] text-lg leading-8 text-ink-soft">{c.lead}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <form action={startAttempt}>
              <input type="hidden" name="mode" value="mixed" />
              <button className="btn btn-primary w-full sm:w-auto">{c.tryFree}</button>
            </form>
            <a href="#lead" className="btn btn-quiet">
              {c.apply}
            </a>
          </div>
          <p className="mt-3 text-sm text-muted">{c.noReg}</p>
        </div>
        <NotebookSheet lang={lang} />
      </section>

      {/* Неделя подготовки — это и правда последовательность, поэтому с номерами */}
      <section className="mt-20">
        <h2 className="font-serif text-3xl font-semibold tracking-tight">{c.weekTitle}</h2>
        <ol className="mt-6 grid gap-x-6 gap-y-6 sm:grid-cols-2 lg:grid-cols-5">
          {c.week.map(([title, body], i) => (
            <li key={title} className="border-t-2 border-ink pt-3">
              <span className="font-serif text-3xl font-semibold text-law tabular-nums">{i + 1}</span>
              <h3 className="mt-1 font-semibold">{title}</h3>
              <p className="mt-1.5 text-[0.95rem] leading-relaxed text-ink-soft">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Содержание курса — как оглавление в конце тетради */}
      <section className="mt-20 grid gap-8 md:grid-cols-[1fr_1.4fr]">
        <div>
          <h2 className="font-serif text-3xl font-semibold tracking-tight">{c.contentsTitle}</h2>
          <p className="mt-3 max-w-[40ch] leading-relaxed text-ink-soft">{c.contentsHint}</p>
        </div>
        <div className="space-y-6">
          {course.sections.map((sec) => (
            <div key={sec.name}>
              <h3 className="font-serif text-lg font-semibold">{sec.name}</h3>
              <ul className="mt-1">
                {sec.lessons.map((l) => (
                  <li key={l.topicId} className="flex items-baseline gap-2 border-b border-dotted border-rule py-2">
                    <span className="min-w-0">{l.name}</span>
                    <span className="flex-1" aria-hidden />
                    <span className="shrink-0 text-sm text-muted tabular-nums">
                      {l.minutes} {c.min}, {l.mastery.total} {plural(lang, l.mastery.total, P_TASKS)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Тарифы: основной формат выделен тёмным листом */}
      <section className="mt-20" id="plans">
        <h2 className="font-serif text-3xl font-semibold tracking-tight">{c.plansTitle}</h2>
        <p className="mt-2 max-w-[60ch] text-ink-soft">{c.plansNote}</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3 md:items-stretch">
          {c.plans.map((p) => {
            const main = p.id === "pro";
            return (
              <div key={p.id} className={`flex flex-col rounded-2xl p-5 ${main ? "bg-ink text-on-ink" : "border border-rule bg-sheet"}`}>
                <h3 className="font-serif text-xl font-semibold">{p.name}</h3>
                <p className={`mt-1 text-sm ${main ? "opacity-75" : "text-muted"}`}>{p.who}</p>
                <p className="mt-4">
                  <span className="font-serif text-4xl font-semibold tabular-nums">{p.price}</span>
                  <span className={`ml-1.5 text-sm ${main ? "opacity-75" : "text-muted"}`}>{c.month}</span>
                </p>
                <ul className="mt-4 flex-1 space-y-2">
                  {p.items.map((it) => (
                    <li key={it} className="flex gap-2.5 leading-snug">
                      <svg viewBox="0 0 20 20" className={`mt-0.5 h-5 w-5 shrink-0 ${main ? "text-on-ink" : "text-good"}`} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                        <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      {it}
                    </li>
                  ))}
                </ul>
                <a
                  href={`/school?plan=${p.id}#lead`}
                  className={`btn mt-5 w-full ${main ? "bg-sheet text-ink hover:opacity-90" : "btn-quiet"}`}
                >
                  {c.choose}
                </a>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-20 grid gap-8 md:grid-cols-[1fr_1.4fr]">
        <h2 className="font-serif text-3xl font-semibold tracking-tight">{c.parentsTitle}</h2>
        <dl className="space-y-5">
          {c.parents.map(([q, a]) => (
            <div key={q}>
              <dt className="font-semibold">{q}</dt>
              <dd className="mt-1 leading-relaxed text-ink-soft">{a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-20 grid gap-8 md:grid-cols-[1fr_1.4fr]">
        <h2 className="font-serif text-3xl font-semibold tracking-tight">{c.faqTitle}</h2>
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

      {/* Заявка — на листе в клетку, как и обложка */}
      <section id="lead" className="graph-paper mt-20 scroll-mt-6 rounded-2xl border border-rule p-5 sm:p-8">
        <div className="grid gap-8 md:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 className="font-serif text-3xl font-semibold tracking-tight">{c.leadTitle}</h2>
            <p className="mt-3 leading-relaxed text-ink-soft">{c.leadHint}</p>
          </div>
          {leadState === "sent" ? (
            <p className="pen-note self-center text-3xl" role="status">
              {c.sent}
            </p>
          ) : (
            <form action={submitLead} className="space-y-4 rounded-xl bg-sheet p-4 sm:p-5">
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
                <input type="checkbox" name="consent" required className="mt-0.5 h-5 w-5 shrink-0" />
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
              <button className="btn btn-primary w-full">{c.send}</button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

function PlanSelect({ lang, selected }: { lang: Lang; selected?: string }) {
  const c = C[lang];
  const value = c.plans.some((p) => p.id === selected) ? selected : "unsure";
  return (
    <select name="plan" defaultValue={value} className="field">
      <option value="unsure">{c.unsure}</option>
      {c.plans.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}, {p.price}
        </option>
      ))}
    </select>
  );
}
