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
 * Витрина онлайн-школы: главная для гостя и /school.
 * Смысл: репетитор, который ловит каждую ошибку (разбор с типом ловушки, план до ЕНТ, куратор).
 * Только реальные факты: числа из данных курса, никаких отзывов и обещаний балла.
 */
const C = {
  ru: {
    h1Lead: "Репетитор, который",
    h1Accent: "ловит каждую ошибку",
    lead: "Профильная математика ЕНТ-2026 для 11 класса и родителей. После каждого ответа — верное решение и тип ловушки: ОДЗ, знак, формула или вычисление. План до ЕНТ строится по твоим ошибкам, куратор видит прогресс и ведёт до экзамена.",
    statsExams: "пробники по формату ЕНТ",
    pilot: "Пилотный набор. Мы не обещаем балл — обещаем систему.",
    tryFree: "Решить 10 задач бесплатно",
    diag: "Пройти диагностику",
    noReg: "Без регистрации. Прогресс можно сохранить потом.",
    phoneLabel: "Пример разбора ошибки",
    phone: { task: "Реши уравнение", equation: "log₂(x − 1) = 3", optA: "x = 8", optB: "x = 9", trap: "2³ = 8 — это x − 1, а не x. Не забудь прибавить 1.", win: "x − 1 = 8, значит x = 9. Верно!", plus: "+1" },
    forecastLabel: "Прогноз балла",
    forecastSub: "Пересчитывается после каждой решённой задачи",
    whyTitle: "Чем мы отличаемся от видео и пробников",
    why: [
      ["Видео объясняет тему", "Одно и то же для всех. Оно не видит, где ошибаешься ты."],
      ["Пробник показывает балл", "Балл есть, причины нет. Мы показываем тип ловушки и тему, где она сидит."],
      ["Решебник даёт ответ", "Ответ не учит. Мы даём верный путь по шагам и план, что решить дальше."],
    ],
    weekTitle: "Как проходит подготовка",
    week: [
      ["Диагностика", "20 заданий в первый день. Видно, какие темы просели."],
      ["План до ЕНТ", "Дата экзамена и цель. План строится по твоим ошибкам."],
      ["День по 15 минут", "Конспект, пример и задания на сегодня. Серия дней держит ритм."],
      ["Разбор ошибок", "Ошибся — сразу решение и ловушка. Можно спросить ИИ и закрепить тему."],
      ["Пробник с прогнозом", "Пробник с таймером как на ЕНТ и прогноз балла. Куратор подскажет, что подтянуть."],
    ],
    contentsTitle: "Что в курсе",
    contentsHint: "Конспект, разобранный пример, типичные ошибки и практика в каждом уроке.",
    min: "мин",
    plansTitle: "Тарифы",
    plansNote: "Цены пилотного набора, в месяц. Первая неделя с куратором — бесплатно, потом выбираешь тариф.",
    payNote: "Оплата переводом на Kaspi по коду заказа. Онлайн-эквайринга нет.",
    month: "в месяц",
    choose: "Выбрать",
    parentsTitle: "Родителям",
    parents: [
      ["Видно, занимается ли ребёнок", "Куратор видит каждый день занятий, точность по темам и сданные домашки. Пропал на 3 дня — он напишет."],
      ["Прогноз, а не обещание", "Прогноз балла по профилю из 50 и грамотности из 10 пересчитывается по решённым задачам. Чем больше решено, тем точнее."],
      ["Честно про пилот", "Это пилотный набор. Мы не обещаем балл или грант и пока не публикуем отзывы: даём план, ежедневную практику и контроль."],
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
    leadNextTitle: "Что дальше",
    leadNext: [
      "Менеджер напишет в WhatsApp и уточнит класс и тариф.",
      "Пройдёшь короткую диагностику — 20 заданий.",
      "Получишь план до ЕНТ и доступ к курсу по выбранному тарифу.",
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
    h1Lead: "Әр қатеңді ұстайтын",
    h1Accent: "репетитор",
    lead: "ЕНТ-2026 бейіндік математикасы — 11-сынып оқушылары мен ата-аналарға. Әр жауаптан кейін дұрыс шешім және тұзақ түрі: ODZ, таңба, формула немесе есептеу. ҰБТ-ға дейінгі жоспар сенің қателеріңе қарай құрылады, куратор прогресті көріп, емтиханға дейін жетелейді.",
    statsExams: "ҰБТ форматындағы сынақтар",
    pilot: "Пилоттық топ. Балл уәде етпейміз — жүйе береміз.",
    tryFree: "10 есепті тегін шешу",
    diag: "Диагностикадан өту",
    noReg: "Тіркелусіз. Прогресті кейін сақтауға болады.",
    phoneLabel: "Қате талдауының мысалы",
    phone: { task: "Теңдеуді шешіңіз", equation: "log₂(x − 1) = 3", optA: "x = 8", optB: "x = 9", trap: "2³ = 8 — бұл x − 1, x емес. 1-ді қосуды ұмытпа.", win: "x − 1 = 8, демек x = 9. Дұрыс!", plus: "+1" },
    forecastLabel: "Балл болжамы",
    forecastSub: "Шешілген әр есептен кейін қайта есептеледі",
    whyTitle: "Біз видеодан және сынақтардан несімен ерекшеленеміз",
    why: [
      ["Видео тақырыпты түсіндіреді", "Барлығына бірдей. Сенің қайда қателесетіңді көрмейді."],
      ["Сынақ балл көрсетеді", "Балл бар, себебі жоқ. Біз тұзақтың түрін және оның қай тақырыпта екенін көрсетеміз."],
      ["Шешімдер кітабы жауап береді", "Жауап үйретпейді. Біз дұрыс жолды қадамдап және не шешу керегін жоспарлап береміз."],
    ],
    weekTitle: "Дайындық қалай өтеді",
    week: [
      ["Диагностика", "Бірінші күні 20 есеп. Қай тақырыптар әлсіз екенін көресің."],
      ["ҰБТ-ға дейінгі жоспар", "Емтихан күні мен мақсат. Жоспар сенің қателеріңе қарай құрылады."],
      ["Күніне 15 минут", "Конспект, мысал және бүгінгі тапсырмалар. Күндер сериясы ырғақты ұстайды."],
      ["Қателерді талдау", "Қателессең — бірден шешім және тұзақ. ЖИ-дан сұрауға және тақырыпты бекітуге болады."],
      ["Сынақ және балл болжамы", "ҰБТ-дағыдай таймерлі сынақ және балл болжамы. Куратор нені күшейту керегін айтады."],
    ],
    contentsTitle: "Курста не бар",
    contentsHint: "Әр сабақта — конспект, талданған мысал, жиі қателер және практика.",
    min: "мин",
    plansTitle: "Тарифтер",
    plansNote: "Пилоттық топтың бағалары, айына. Куратормен бірінші апта — тегін, кейін тариф таңдайсың.",
    payNote: "Kaspi арқылы аударым, тапсырыс коды бойынша. Онлайн-эквайринг жоқ.",
    month: "айына",
    choose: "Таңдау",
    parentsTitle: "Ата-аналарға",
    parents: [
      ["Баланың оқып жүргені көрінеді", "Куратор әр сабақ күнін, тақырыптар бойынша дәлдікті және тапсырылған үй жұмыстарын көреді. 3 күн жоғалса — ол жазады."],
      ["Болжам, уәде емес", "Профиль бойынша 50 балл және грамотность бойынша 10 балл болжамы шешілген есептерге қарай қайта есептеледі. Көп шешілсе, дәлірек болады."],
      ["Пилот туралы шынын айтамыз", "Бұл пилоттық топ. Балл немесе грант уәде етпейміз және әзірге пікірлерді жарияламаймыз: жоспар, күнделікті практика және бақылау береміз."],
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
    leadNextTitle: "Әрі қарай не болады",
    leadNext: [
      "Менеджер WhatsApp-қа жазып, сыныбы мен тарифін нақтылайды.",
      "Қысқа диагностикадан өтесің — 20 есеп.",
      "ҰБТ-ға дейінгі жоспар мен таңдаған тариф бойынша курсқа қолжетімділік аласың.",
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


export async function SchoolLanding({ lang, leadState, plan }: { lang: Lang; leadState?: "sent" | "error"; plan?: string }) {
  const c = C[lang];
  const [course] = await getCourse(null, lang);
  const plans = planCopy(lang);
  // Числа — из данных курса, не из текста
  const lessonCount = course.sections.reduce((n, sec) => n + sec.lessons.length, 0);
  const taskCount = course.sections.reduce((n, sec) => n + sec.lessons.reduce((m, l) => m + l.mastery.total, 0), 0);
  const stats = `${lessonCount} ${plural(lang, lessonCount, P_LESSONS)} · ${taskCount} ${plural(lang, taskCount, P_TASKS)} · ${c.statsExams}`;

  return (
    <main data-wide className="mx-auto max-w-6xl px-4">
      {/* Герой: заголовок и два действия слева, демо-разбор и прогноз справа — колонка заполнена */}
      <section className="rise mt-6 grid items-center gap-10 md:grid-cols-[1.05fr_1fr]">
        <div>
          <h1 className="font-serif text-[2.4rem] leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl">
            {c.h1Lead} <span className="text-law">{c.h1Accent}</span>
          </h1>
          <p className="mt-5 max-w-[58ch] text-lg leading-8 text-ink-soft">{c.lead}</p>
          <p className="mt-4 font-semibold tabular-nums">{stats}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <form action={startAttempt}>
              <input type="hidden" name="mode" value="mixed" />
              <button className="btn btn-primary press w-full sm:w-auto">{c.tryFree}</button>
            </form>
            <Link href="/register" className="btn btn-quiet press w-full sm:w-auto">
              {c.diag}
            </Link>
          </div>
          <p className="mt-3 text-sm text-muted">{c.noReg}</p>
          <p className="mt-2 text-sm text-ink-soft">{c.pilot}</p>
        </div>
        <div className="flex flex-col gap-4">
          <PhoneDemo copy={{ label: c.phoneLabel, ...c.phone }} />
          <div className="card flex items-center gap-4 p-4">
            {/* Кольцо — декоративное: число прогноза показывается в кабинете ученика */}
            <ProgressRing value={0.6} size={72} />
            <div>
              <p className="font-bold tracking-tight">{c.forecastLabel}</p>
              <p className="text-sm text-muted">{c.forecastSub}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Отличие: честно о том, чем это отличается от видео, пробников и решебников */}
      <section className="rise mt-20" style={{ animationDelay: "80ms" }}>
        <h2 className="font-serif text-3xl font-bold tracking-tight">{c.whyTitle}</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {c.why.map(([title, body]) => (
            <article key={title} className="card p-5">
              <h3 className="font-bold tracking-tight">{title}</h3>
              <p className="mt-2 leading-relaxed text-ink-soft">{body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Как проходит подготовка — пять шагов в ряд */}
      <section className="rise mt-20" style={{ animationDelay: "120ms" }}>
        <h2 className="font-serif text-3xl font-bold tracking-tight">{c.weekTitle}</h2>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {c.week.map(([title, body]) => (
            <article key={title} className="card border-t-2 border-t-law p-4">
              <h3 className="font-bold tracking-tight">{title}</h3>
              <p className="mt-1.5 text-[0.95rem] leading-relaxed text-ink-soft">{body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Что в курсе — разделы раскрываются, счётчики из данных курса */}
      <section className="rise mt-20 grid gap-8 md:grid-cols-[1fr_1.8fr]" style={{ animationDelay: "160ms" }}>
        <div>
          <h2 className="font-serif text-3xl font-bold tracking-tight">{c.contentsTitle}</h2>
          <p className="mt-3 leading-relaxed text-ink-soft">{c.contentsHint}</p>
          <p className="mt-3 font-semibold tabular-nums">{stats}</p>
        </div>
        <div className="columns-1 gap-3 md:columns-2">
          {course.sections.map((sec, si) => (
            <details key={sec.name} open={si === 0} className="group mb-3 break-inside-avoid rounded-2xl border border-rule bg-sheet">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
                <span className="font-bold tracking-tight">{sec.name}</span>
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

      {/* Родителям: прогноз, отчёт, честная пометка про пилот */}
      <section className="rise mt-20" style={{ animationDelay: "200ms" }}>
        <h2 className="font-serif text-3xl font-bold tracking-tight">{c.parentsTitle}</h2>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {c.parents.map(([q, a]) => (
            <div key={q} className="card p-5">
              <dt className="font-bold tracking-tight">{q}</dt>
              <dd className="mt-2 leading-relaxed text-ink-soft">{a}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Тарифы: основной (pro) — мятной карточкой */}
      <section className="rise mt-20" id="plans" style={{ animationDelay: "240ms" }}>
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
        <p className="mt-4 text-sm text-muted">{c.payNote}</p>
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
            <p className="mt-8 font-bold tracking-tight">{c.leadNextTitle}</p>
            <ol className="mt-3 space-y-3">
              {c.leadNext.map((step) => (
                <li key={step} className="flex gap-3 leading-relaxed text-ink-soft">
                  <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-law" aria-hidden />
                  {step}
                </li>
              ))}
            </ol>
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
