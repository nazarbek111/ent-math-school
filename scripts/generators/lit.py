"""Математическая грамотность: задачи из жизни, 4 варианта, один верный."""
from fractions import Fraction as Fr
import math
from core import *

NAMES = ["Айгерим", "Данияр", "Аружан", "Ерасыл", "Мадина", "Нурлан", "Алия", "Тимур", "Жансая", "Арман"]


def pct(v):
    """Процент для варианта: целое или с одним знаком после запятой."""
    f = round(float(v), 1)
    return (str(int(f)) if f == int(f) else f"{f:.1f}".replace(".", ","))


def money(v):
    return plain(v)


# ---------- 01 Логические задачи с числами ----------

def shopping_change(r):
    n, p = r.randint(2, 6), r.choice([150, 180, 220, 250, 320, 350, 400, 450])
    m, q = r.randint(1, 4), r.choice([90, 120, 160, 200, 280, 300])
    bill = r.choice([5000, 10000, 20000])
    total = n * p + m * q
    if total >= bill:
        raise Skip()
    name = r.choice(NAMES)
    ch = bill - total
    return single(
        prompt=T(f"В магазине купили {ru(n, 'тетрадь', 'тетради', 'тетрадей')} по {p} ₸ и {ru(m, 'ручку', 'ручки', 'ручек')} по {q} ₸ и заплатили купюрой {bill} ₸. Сколько тенге сдачи должны дать?",
                 f"Дүкеннен әрқайсысы {p} ₸ болатын {n} дәптер және әрқайсысы {q} ₸ болатын {m} қалам сатып алып, {bill} ₸ купюрамен төледі. Неше теңге қайтарым берілуі керек?"),
        correct=money(ch),
        wrongs=[(money(bill - p - q), "condition"), (money(total), "condition"), (money(bill - n * p - q) if m > 1 else money(ch - 100), "calc")],
        steps=[step(f"Стоимость покупки: ${n} \\cdot {p} + {m} \\cdot {q} = {n*p} + {m*q} = {total}$ ₸.", f"Сатып алу құны: ${n} \\cdot {p} + {m} \\cdot {q} = {n*p} + {m*q} = {total}$ ₸."),
               step(f"Сдача: ${bill} - {total} = {ch}$ ₸.", f"Қайтарым: ${bill} - {total} = {ch}$ ₸."),
               step("Ошибка: забыть умножить цену на количество.", "Қате: бағаны санына көбейтуді ұмыту.", True)],
        difficulty=1, verify=f"{bill}-({n}*{p}+{m}*{q})")


def packs_needed(r):
    k = r.choice([6, 8, 10, 12, 15, 20, 24])
    N = r.randint(30, 200)
    if N % k == 0:
        raise Skip()
    ans = -(-N // k)
    item = r.choice([("пирожков", "бәліш", "упаковка", "қорап"), ("бутылок воды", "бөтелке су", "упаковка", "қаптама"), ("тетрадей", "дәптер", "пачка", "бума")])
    return single(
        prompt=T(f"Для школьного мероприятия нужно {N} {item[0]}. В одной упаковке {ru(k, 'штука', 'штуки', 'штук')}. Какое наименьшее число упаковок нужно купить?",
                 f"Мектеп іс-шарасына {N} {item[1]} керек. Бір қаптамада {k} дана бар. Ең кемі неше қаптама сатып алу керек?"),
        correct=str(ans),
        wrongs=[(str(ans - 1), "condition"), (str(ans + 1), "calc"), (str(N * k) if N * k < 10**5 else str(ans * 2), "formula")],
        steps=[step(f"${N} : {k} = {N // k}$ (остаток ${N % k}$).", f"${N} : {k} = {N // k}$ (қалдық ${N % k}$)."),
               step(f"Остатку тоже нужна упаковка: ${N // k} + 1 = {ans}$.", f"Қалдыққа да қаптама керек: ${N // k} + 1 = {ans}$."),
               step("Ошибка: отбросить остаток и купить меньше, чем нужно.", "Қате: қалдықты тастап, керегінен аз сатып алу.", True)],
        difficulty=2, verify=f"({N}-{N % k})/{k}+1")


def time_end(r):
    h, mm = r.randint(8, 13), r.choice([0, 10, 15, 30, 40])
    k, lesson, brk = r.randint(3, 6), r.choice([40, 45]), r.choice([5, 10])
    total = k * lesson + (k - 1) * brk
    end = h * 60 + mm + total
    fmt = lambda t: f"{t // 60}:{t % 60:02d}"
    return single(
        prompt=T(f"Уроки начинаются в {h}:{mm:02d}. Урок длится {lesson} минут, перемена — {brk} минут. Во сколько закончится {k}-й урок?",
                 f"Сабақтар {h}:{mm:02d}-де басталады. Сабақ {lesson} минут, үзіліс {brk} минут. {k}-сабақ нешеде аяқталады?"),
        correct=fmt(end),
        wrongs=[(fmt(end + brk), "condition"), (fmt(h * 60 + mm + k * lesson), "condition"), (fmt(end - lesson), "calc")],
        steps=[step(f"${k}$ уроков и ${k - 1}$ перемен(ы) между ними: ${k} \\cdot {lesson} + {k - 1} \\cdot {brk} = {total}$ мин.", f"${k}$ сабақ және олардың арасында ${k - 1}$ үзіліс: ${k} \\cdot {lesson} + {k - 1} \\cdot {brk} = {total}$ мин."),
               step(f"{h}:{mm:02d} + {total} мин = {fmt(end)}.", f"{h}:{mm:02d} + {total} мин = {fmt(end)}."),
               step(f"Ошибка: посчитать ${k}$ перемен — после последнего урока перемены нет.", f"Қате: ${k}$ үзіліс есептеу — соңғы сабақтан кейін үзіліс жоқ.", True)],
        difficulty=2)


def cheaper_pack(r):
    a, b = r.choice([(4, 6), (3, 5), (6, 10), (2, 5), (5, 8)])
    pa, pb = a * r.randint(150, 300), None
    unit_a = Fr(pa, a)
    unit_b = unit_a - r.choice([10, 15, 20, 25, 30])
    pb = unit_b * b
    if pb.denominator != 1:
        raise Skip()
    best = min(unit_a, unit_b)
    return single(
        prompt=T(f"Йогурт продают в упаковке по {a} шт. за {pa} ₸ и по {b} шт. за {int(pb)} ₸. Сколько тенге стоит один йогурт в более выгодной упаковке?",
                 f"Йогурт {a} данадан {pa} ₸-ге және {b} данадан {int(pb)} ₸-ге сатылады. Тиімдірек қаптамада бір йогурт неше теңге тұрады?"),
        correct=plain(best),
        wrongs=[(opt(max(unit_a, unit_b)), "condition"), (opt(Fr(pa + pb, a + b)) if Fr(pa + pb, a + b) not in (unit_a, unit_b) else plain(best - 5), "formula"), (opt(Fr(int(pb) - pa, b - a)) if Fr(int(pb) - pa, b - a) not in (unit_a, unit_b, Fr(pa + pb, a + b)) else plain(best + 3), "calc")],
        steps=[step(f"Цена за штуку: ${pa} : {a} = {plain(unit_a)}$ ₸ и ${int(pb)} : {b} = {plain(unit_b)}$ ₸.", f"Бір дананың бағасы: ${pa} : {a} = {plain(unit_a)}$ ₸ және ${int(pb)} : {b} = {plain(unit_b)}$ ₸."),
               step(f"Выгоднее, где дешевле штука: ${plain(best)}$ ₸.", f"Бір данасы арзан қаптама тиімді: ${plain(best)}$ ₸."),
               step("Ошибка: сравнивать цены упаковок, а не цену одной штуки.", "Қате: бір дананың бағасын емес, қаптамалардың бағасын салыстыру.", True)],
        difficulty=1, verify=f"{int(pb)}/{b}")


# ---------- 02 Текстовые задачи с уравнениями ----------

def ages(r):
    d = r.randint(8, 20)
    gap = r.randint(20, 35)
    S = 2 * d + gap
    return single(
        prompt=T(f"Сумма возрастов мамы и дочери — {ru(S, 'год', 'года', 'лет')}, мама старше дочери на {ru(gap, 'год', 'года', 'лет')}. Сколько лет дочери?", f"Анасы мен қызының жастарының қосындысы — {S}, анасы қызынан {gap} жас үлкен. Қызы неше жаста?"),
        correct=str(d),
        wrongs=[(str(d + gap), "condition"), (opt(Fr(S, 2)), "formula"), (str(S - gap), "calc")],
        steps=[step(f"Пусть дочери $x$ лет, маме $x + {gap}$: $x + x + {gap} = {S}$.", f"Қызы $x$ жаста, анасы $x + {gap}$ болсын: $x + x + {gap} = {S}$."),
               step(f"$2x = {S - gap}$, $x = {d}$.", f"$2x = {S - gap}$, $x = {d}$."),
               step("Ошибка: вычесть разницу и забыть разделить на 2.", "Қате: айырманы азайтып, 2-ге бөлуді ұмыту.", True)],
        difficulty=1, verify=f"({S}-{gap})/2")


def tickets(r):
    a, c = r.choice([(2500, 1500), (3000, 2000), (1800, 1000), (2200, 1200), (4000, 2500)])
    kids, adults = r.randint(2, 12), r.randint(2, 10)
    N, S = kids + adults, kids * c + adults * a
    return single(
        prompt=T(f"Взрослый билет в кино стоит {a} ₸, детский — {c} ₸. Купили {ru(N, 'билет', 'билета', 'билетов')} на {S} ₸. Сколько было детских билетов?", f"Кинотеатрда ересек билет {a} ₸, балалар билеті {c} ₸. {S} ₸-ге {N} билет сатып алынды. Балалар билеті нешеу?"),
        correct=str(kids),
        wrongs=[(str(adults) if adults != kids else str(kids + 1), "condition"), (str(S // a) if S // a not in (kids, adults) else str(kids + 2), "formula"), (str(N - S // a) if N - S // a not in (kids, adults, S // a) and N - S // a > 0 else str(kids + 3), "calc")],
        steps=[step(f"Детских $x$, взрослых ${N} - x$: ${c}x + {a}({N} - x) = {S}$.", f"Балалар билеті $x$, ересек ${N} - x$: ${c}x + {a}({N} - x) = {S}$."),
               step(f"${a*N} - {a - c}x = {S}$, $x = {kids}$.", f"${a*N} - {a - c}x = {S}$, $x = {kids}$."),
               step("Ошибка: найти число взрослых билетов вместо детских.", "Қате: балалар билетінің орнына ересек билет санын табу.", True)],
        difficulty=2, verify=f"({a}*{N}-{S})/({a}-{c})")


WORK = [(3, 6, 2), (4, 12, 3), (6, 12, 4), (10, 15, 6), (12, 24, 8), (20, 30, 12), (6, 3, 2), (12, 4, 3), (15, 10, 6), (30, 20, 12), (8, 24, 6), (9, 18, 6), (21, 42, 14)]


def work_rate(r):
    a, b, t = r.choice(WORK)
    return single(
        prompt=T(f"Один насос наполняет бассейн за {a} ч, другой — за {b} ч. За сколько часов они наполнят бассейн, работая вместе?", f"Бір сорғы бассейнді {a} сағатта, екіншісі {b} сағатта толтырады. Бірге жұмыс істесе, бассейнді неше сағатта толтырады?"),
        correct=str(t),
        wrongs=[(opt(Fr(a + b, 2)), "formula"), (str(a + b), "formula"), (str(abs(a - b)) if abs(a - b) != t else str(t + 1), "calc")],
        steps=[step(f"За час: $\\frac{{1}}{{{a}}} + \\frac{{1}}{{{b}}} = {tex(Fr(1, a) + Fr(1, b))}$ бассейна.", f"Бір сағатта: $\\frac{{1}}{{{a}}} + \\frac{{1}}{{{b}}} = {tex(Fr(1, a) + Fr(1, b))}$ бассейн."),
               step(f"Время: $1 : {tex(Fr(1, a) + Fr(1, b))} = {t}$ ч.", f"Уақыт: $1 : {tex(Fr(1, a) + Fr(1, b))} = {t}$ сағ."),
               step("Ошибка: взять среднее время — вместе работают быстрее каждого насоса.", "Қате: орташа уақытты алу — бірге әр сорғыдан жылдам жұмыс істейді.", True)],
        difficulty=3, verify=f"1/(1/{a}+1/{b})")


def meeting(r):
    v1, v2 = r.choice([60, 70, 80, 90]), r.choice([50, 60, 70, 75])
    t = r.choice([Fr(3, 2), 2, Fr(5, 2), 3, 4])
    D = (v1 + v2) * t
    if D.denominator != 1:
        raise Skip()
    return single(
        prompt=T(f"Из Алматы и Талдыкоргана навстречу друг другу одновременно выехали две машины со скоростями {v1} км/ч и {v2} км/ч. Расстояние между городами {int(D)} км. Через сколько часов они встретятся?",
                 f"Алматы мен Талдықорғаннан бір-біріне қарсы бір мезгілде жылдамдықтары {v1} км/сағ және {v2} км/сағ екі көлік шықты. Қалалар арасы {int(D)} км. Олар неше сағаттан кейін кездеседі?"),
        correct=plain(t),
        wrongs=[(opt(Fr(D, abs(v1 - v2))) if v1 != v2 else plain(t + 1), "sign"), (opt(Fr(D, v1)), "condition"), (opt(Fr(D, v1 + v2) * 2), "calc")],
        steps=[step(f"Скорость сближения: ${v1} + {v2} = {v1 + v2}$ км/ч.", f"Жақындасу жылдамдығы: ${v1} + {v2} = {v1 + v2}$ км/сағ."),
               step(f"$t = {int(D)} : {v1 + v2} = {plain(t)}$ ч.", f"$t = {int(D)} : {v1 + v2} = {plain(t)}$ сағ."),
               step("Ошибка: при движении навстречу вычитать скорости.", "Қате: қарсы қозғалыста жылдамдықтарды азайту.", True)],
        difficulty=2, verify=f"{int(D)}/({v1}+{v2})")


# ---------- 03 Проценты и диаграммы ----------

def discount(r):
    P = r.choice([4500, 6000, 8000, 12000, 15000, 18000, 24000, 9500])
    d = r.choice([10, 15, 20, 25, 30, 40])
    new = Fr(P * (100 - d), 100)
    return single(
        prompt=T(f"Кроссовки стоили {P} ₸. В «Чёрную пятницу» на них скидка {d}%. Сколько они стоят со скидкой (в тенге)?", f"Кроссовка {P} ₸ тұрды. «Қара жұмада» оған {d}% жеңілдік. Жеңілдікпен неше теңге тұрады?"),
        correct=plain(new),
        wrongs=[(opt(Fr(P * d, 100)), "condition"), (opt(P - d), "formula"), (opt(Fr(P * (100 + d), 100)), "sign")],
        steps=[step(f"{d}% от {P}: ${P} \\cdot {tex(Fr(d, 100))} = {plain(Fr(P * d, 100))}$ ₸.", f"{P}-тің {d}%-ы: ${P} \\cdot {tex(Fr(d, 100))} = {plain(Fr(P * d, 100))}$ ₸."),
               step(f"Цена со скидкой: ${P} - {plain(Fr(P * d, 100))} = {plain(new)}$ ₸.", f"Жеңілдікпен бағасы: ${P} - {plain(Fr(P * d, 100))} = {plain(new)}$ ₸."),
               step("Ошибка: дать в ответ размер скидки, а не новую цену.", "Қате: жаңа бағаның орнына жеңілдік мөлшерін беру.", True)],
        difficulty=1, verify=f"{P}*(100-{d})/100")


def up_down(r):
    P = r.choice([10000, 20000, 50000, 8000, 40000])
    a = r.choice([10, 20, 25, 30, 50])
    final = Fr(P * (100 + a) * (100 - a), 10000)
    return single(
        prompt=T(f"Цену телефона {P} ₸ сначала повысили на {a}%, а потом понизили на {a}%. Какой стала цена (в тенге)?", f"{P} ₸ тұратын телефонның бағасын алдымен {a}%-ға көтеріп, кейін {a}%-ға төмендетті. Бағасы неше теңге болды?"),
        correct=plain(final),
        wrongs=[(opt(P), "formula"), (opt(Fr(P * (100 + a), 100)), "condition"), (opt(P + Fr(P * a * a, 10000)), "sign")],
        steps=[step(f"После повышения: ${P} \\cdot {tex(Fr(100 + a, 100))} = {plain(Fr(P * (100 + a), 100))}$ ₸.", f"Көтерілгеннен кейін: ${P} \\cdot {tex(Fr(100 + a, 100))} = {plain(Fr(P * (100 + a), 100))}$ ₸."),
               step(f"После понижения на {a}% от новой цены: ${plain(Fr(P * (100 + a), 100))} \\cdot {tex(Fr(100 - a, 100))} = {plain(final)}$ ₸.", f"Жаңа бағадан {a}%-ға төмендегеннен кейін: ${plain(Fr(P * (100 + a), 100))} \\cdot {tex(Fr(100 - a, 100))} = {plain(final)}$ ₸."),
               step("Ошибка: считать, что +a% и −a% компенсируют друг друга: проценты берутся от разных чисел.", "Қате: +a% пен −a% бірін-бірі жояды деп ойлау: пайыздар әртүрлі сандардан алынады.", True)],
        difficulty=3, verify=f"{P}*(100+{a})*(100-{a})/10000")


def pie_chart(r):
    N = r.choice([200, 240, 300, 400, 500, 600, 800, 1200])
    cats = r.choice([[("футбол", "футбол"), ("баскетбол", "баскетбол"), ("волейбол", "волейбол"), ("шахматы", "шахмат")],
                     [("математика", "математика"), ("история", "тарих"), ("биология", "биология"), ("английский", "ағылшын тілі")],
                     [("TikTok", "TikTok"), ("Instagram", "Instagram"), ("YouTube", "YouTube"), ("Telegram", "Telegram")]])
    shares = r.choice([[35, 25, 25, 15], [40, 30, 20, 10], [30, 30, 25, 15], [45, 25, 20, 10], [50, 20, 15, 15], [35, 30, 20, 15]])
    i = r.randint(0, 3)
    val = Fr(N * shares[i], 100)
    if val.denominator != 1:
        raise Skip()
    tr = ", ".join(f"{c[0]} — {s}%" for c, s in zip(cats, shares))
    tk = ", ".join(f"{c[1]} — {s}%" for c, s in zip(cats, shares))
    j = (i + 1) % 4
    return single(
        prompt=T(f"Опросили {N} школьников. Круговая диаграмма ответов: {tr}. Сколько школьников выбрали «{cats[i][0]}»?", f"{N} оқушыдан сауалнама алынды. Жауаптардың дөңгелек диаграммасы: {tk}. Қанша оқушы «{cats[i][1]}» таңдады?"),
        correct=plain(val),
        wrongs=[(str(shares[i]), "condition"), (opt(Fr(N * shares[j], 100)) if shares[j] != shares[i] else plain(val + 10), "condition"), (opt(Fr(N, shares[i])) if Fr(N, shares[i]) != val else plain(val - 4), "formula")],
        steps=[step(f"«{cats[i][0]}» — ${shares[i]}\\%$ от ${N}$.", f"«{cats[i][1]}» — ${N}$-нің ${shares[i]}\\%$-ы."),
               step(f"${N} \\cdot {tex(Fr(shares[i], 100))} = {plain(val)}$.", f"${N} \\cdot {tex(Fr(shares[i], 100))} = {plain(val)}$."),
               step("Ошибка: ответить процентом вместо количества людей.", "Қате: адам санының орнына пайызбен жауап беру.", True)],
        difficulty=1, verify=f"{N}*{shares[i]}/100")


def percent_change(r):
    old = r.choice([200000, 250000, 300000, 400000, 160000, 180000])
    p = r.choice([5, 8, 10, 12, 15, 20, 25])
    new = old * (100 + p) // 100
    return single(
        prompt=T(f"Зарплата выросла с {old} ₸ до {new} ₸. На сколько процентов она выросла?", f"Жалақы {old} ₸-ден {new} ₸-ге өсті. Ол неше пайызға өсті?"),
        correct=f"{p}%",
        wrongs=[(f"{plain(Fr((new - old) * 100, new))}%", "formula"), (f"{plain(Fr(new * 100, old))}%", "formula"), (f"{plain(Fr(new - old, 1000))}%" if Fr(new - old, 1000) != p else f"{p + 2}%", "calc")],
        steps=[step(f"Рост: ${new} - {old} = {new - old}$ ₸.", f"Өсім: ${new} - {old} = {new - old}$ ₸."),
               step(f"В процентах от старой зарплаты: $\\frac{{{new - old}}}{{{old}}} \\cdot 100\\% = {p}\\%$.", f"Бұрынғы жалақының пайызымен: $\\frac{{{new - old}}}{{{old}}} \\cdot 100\\% = {p}\\%$."),
               step("Ошибка: делить на новую зарплату — процент считают от исходного значения.", "Қате: жаңа жалақыға бөлу — пайыз бастапқы мәннен есептеледі.", True)],
        difficulty=3, verify=f"({new}-{old})/{old}*100")


# ---------- 04 Среднее, медиана, мода, размах ----------

def data_list(r, n, lo, hi):
    return [r.randint(lo, hi) for _ in range(n)]


def mean(r):
    n = r.choice([5, 6, 8])
    xs = data_list(r, n, 2, 30)
    if sum(xs) % n:
        raise Skip()
    m = sum(xs) // n
    s = sorted(xs)
    med = Fr(s[n // 2 - 1] + s[n // 2], 2) if n % 2 == 0 else Fr(s[n // 2])
    if med == m:
        raise Skip()
    return single(
        prompt=T(f"Температура воздуха (°C) за {n} дней: {', '.join(map(str, xs))}. Найдите среднюю температуру.", f"{n} күндегі ауа температурасы (°C): {', '.join(map(str, xs))}. Орташа температураны табыңыз."),
        correct=str(m),
        wrongs=[(opt(med), "formula"), (str(max(xs) - min(xs)) if max(xs) - min(xs) not in (m, med) else str(m + 2), "formula"), (str(sum(xs)) if sum(xs) != m else str(m + 1), "condition")],
        steps=[step(f"Сумма: ${' + '.join(map(str, xs))} = {sum(xs)}$.", f"Қосындысы: ${' + '.join(map(str, xs))} = {sum(xs)}$."),
               step(f"Среднее: ${sum(xs)} : {n} = {m}$.", f"Орташасы: ${sum(xs)} : {n} = {m}$."),
               step("Ошибка: перепутать среднее с медианой (серединой упорядоченного ряда).", "Қате: орташаны медианамен (реттелген қатардың ортасы) шатастыру.", True)],
        difficulty=1, verify=f"({'+'.join(map(str, xs))})/{n}")


def median(r):
    n = r.choice([5, 7, 6, 8])
    xs = data_list(r, n, 50, 100)
    s = sorted(xs)
    med = Fr(s[n // 2 - 1] + s[n // 2], 2) if n % 2 == 0 else Fr(s[n // 2])
    mid_unsorted = Fr(xs[n // 2 - 1] + xs[n // 2], 2) if n % 2 == 0 else Fr(xs[n // 2])
    avg = Fr(sum(xs), n)
    if len({med, mid_unsorted, avg}) < 3:
        raise Skip()
    return single(
        prompt=T(f"Баллы учеников за пробный ЕНТ: {', '.join(map(str, xs))}. Найдите медиану.", f"Оқушылардың сынақ ҰБТ ұпайлары: {', '.join(map(str, xs))}. Медиананы табыңыз."),
        correct=plain(med),
        wrongs=[(opt(mid_unsorted), "condition"), (opt(avg), "formula"), (opt(Fr(max(xs) + min(xs), 2)) if Fr(max(xs) + min(xs), 2) not in (med, mid_unsorted, avg) else plain(med + 1), "formula")],
        steps=[step(f"Упорядочим: {', '.join(map(str, s))}.", f"Реттейміз: {', '.join(map(str, s))}."),
               step(("Чисел чётное число — медиана равна полусумме двух средних: " if n % 2 == 0 else "Медиана — число в середине: ") + f"${plain(med)}$.", ("Сандар жұп — медиана екі ортаңғы санның жарты қосындысы: " if n % 2 == 0 else "Медиана — ортадағы сан: ") + f"${plain(med)}$."),
               step("Ошибка: взять середину неупорядоченного ряда.", "Қате: реттелмеген қатардың ортасын алу.", True)],
        difficulty=1)


def range_mode(r):
    xs = data_list(r, 7, 1, 12)
    mode_val = r.choice(xs)
    xs += [mode_val, mode_val]
    r.shuffle(xs)
    from collections import Counter
    c = Counter(xs).most_common()
    if len(c) > 1 and c[0][1] == c[1][1]:
        raise Skip()
    ask = r.choice(["range", "mode"])
    rng = max(xs) - min(xs)
    mo = c[0][0]
    val = rng if ask == "range" else mo
    other = mo if ask == "range" else rng
    avg = Fr(sum(xs), len(xs))
    q = ("размах" if ask == "range" else "моду")
    qk = ("құлашын" if ask == "range" else "модасын")
    return single(
        prompt=T(f"Число пропусков уроков у учеников класса: {', '.join(map(str, xs))}. Найдите {q} ряда.", f"Сынып оқушыларының сабақ жіберу саны: {', '.join(map(str, xs))}. Қатардың {qk} табыңыз."),
        correct=str(val),
        wrongs=[(str(other) if other != val else str(val + 1), "formula"), (opt(avg) if avg not in (val, other) else str(val + 2), "formula"), (str(max(xs)) if max(xs) not in (val, other) else str(val + 3), "condition")],
        steps=[step("Размах — разность наибольшего и наименьшего значений; мода — значение, которое встречается чаще всего.", "Құлаш — ең үлкен және ең кіші мәндердің айырмасы; мода — ең жиі кездесетін мән."),
               step(f"Наибольшее ${max(xs)}$, наименьшее ${min(xs)}$, размах ${rng}$; чаще всего встречается ${mo}$.", f"Ең үлкені ${max(xs)}$, ең кішісі ${min(xs)}$, құлашы ${rng}$; ең жиі кездесетіні ${mo}$."),
               step("Ошибка: перепутать размах и моду.", "Қате: құлаш пен моданы шатастыру.", True)],
        difficulty=1, verify=(f"{max(xs)}-{min(xs)}" if ask == "range" else None))


def mean_missing(r):
    n = r.choice([4, 5])
    target = r.randint(60, 90)
    known = data_list(r, n - 1, 50, 100)
    last = target * n - sum(known)
    if not 0 <= last <= 100:
        raise Skip()
    return single(
        prompt=T(f"Средний балл за {ru(n, 'тест', 'теста', 'тестов')} должен быть {target}. За первые {ru(n - 1, 'тест', 'теста', 'тестов')} получено: {', '.join(map(str, known))}. Сколько баллов нужно набрать на последнем тесте?", f"{n} тест бойынша орташа ұпай {target} болуы керек. Алғашқы {n - 1} тестте: {', '.join(map(str, known))}. Соңғы тестте неше ұпай жинау керек?"),
        correct=str(last),
        wrongs=[(str(target), "formula"), (opt(Fr(sum(known), n - 1)) if Fr(sum(known), n - 1) not in (last, target) else str(last + 2), "formula"), (str(target * (n - 1) - sum(known)) if 0 < target * (n - 1) - sum(known) != last else str(last + 5), "calc")],
        steps=[step(f"Нужная сумма: ${target} \\cdot {n} = {target*n}$.", f"Қажетті қосынды: ${target} \\cdot {n} = {target*n}$."),
               step(f"Уже есть ${sum(known)}$, значит последний тест: ${target*n} - {sum(known)} = {last}$.", f"Қазірдің өзінде ${sum(known)}$ бар, демек соңғы тест: ${target*n} - {sum(known)} = {last}$."),
               step("Ошибка: решить, что на последнем тесте нужно ровно среднее значение.", "Қате: соңғы тестте дәл орташа мән керек деп ойлау.", True)],
        difficulty=2, verify=f"{target}*{n}-({'+'.join(map(str, known))})")


# ---------- 05 Таблицы, множества, комбинаторика, вероятность ----------

def prob_simple(r):
    red, blue, green = r.randint(1, 9), r.randint(1, 9), r.randint(1, 9)
    tot = red + blue + green
    val = Fr(red, tot)
    return single(
        prompt=T(f"В мешке {red} красных, {blue} синих и {green} зелёных шаров. Наугад достают один шар. Какова вероятность, что он красный?", f"Қапта {red} қызыл, {blue} көк және {green} жасыл шар бар. Кездейсоқ бір шар алынады. Оның қызыл болу ықтималдығы қандай?"),
        correct=opt(val),
        wrongs=[(opt(Fr(red, blue + green)) if Fr(red, blue + green) != val else opt(val / 2), "formula"), (opt(Fr(1, 3)) if Fr(1, 3) != val else opt(Fr(1, 2)), "condition"), (opt(Fr(blue + green, tot)) if Fr(blue + green, tot) != val else opt(Fr(1, tot)), "calc")],
        steps=[step(f"Всего шаров ${tot}$, благоприятных (красных) ${red}$.", f"Барлық шар ${tot}$, қолайлы (қызыл) ${red}$."),
               step(f"$P = \\frac{{{red}}}{{{tot}}}{' = ' + tex(val) if val != Fr(red, tot) or val.denominator != tot else ''}$.", f"$P = \\frac{{{red}}}{{{tot}}}{' = ' + tex(val) if val != Fr(red, tot) or val.denominator != tot else ''}$."),
               step("Ошибка: делить на число остальных шаров, а не на общее число.", "Қате: жалпы санға емес, қалған шарлар санына бөлу.", True)],
        difficulty=1, verify=f"{red}/({red}+{blue}+{green})")


def combos(r):
    a, b, c = r.randint(2, 6), r.randint(2, 5), r.randint(2, 4)
    val = a * b * c
    return single(
        prompt=T(f"У Алии {ru(a, 'футболка', 'футболки', 'футболок')}, {ru(b, 'пара джинсов', 'пары джинсов', 'пар джинсов')} и {ru(c, 'пара кроссовок', 'пары кроссовок', 'пар кроссовок')}. Сколько разных комплектов «футболка + джинсы + кроссовки» она может составить?", f"Алияда {a} футболка, {b} джинсы және {c} жұп кроссовка бар. Ол неше түрлі «футболка + джинсы + кроссовка» жиынтығын құрай алады?"),
        correct=str(val),
        wrongs=[(str(a + b + c), "formula"), (str(a * b), "condition"), (str(val // 2) if val // 2 != a + b + c else str(val - 1), "calc")],
        steps=[step("Правило произведения: каждый выбор футболки сочетается с каждым выбором джинсов и кроссовок.", "Көбейту ережесі: футболканың әр таңдауы джинсы мен кроссовканың әр таңдауымен үйлеседі."),
               step(f"${a} \\cdot {b} \\cdot {c} = {val}$.", f"${a} \\cdot {b} \\cdot {c} = {val}$."),
               step("Ошибка: сложить варианты вместо умножения.", "Қате: нұсқаларды көбейтудің орнына қосу.", True)],
        difficulty=1, verify=f"{a}*{b}*{c}")


def venn(r):
    N = r.randint(25, 35)
    both = r.randint(2, 8)
    a, b = r.randint(both + 3, 18), r.randint(both + 3, 16)
    union = a + b - both
    if union > N:
        raise Skip()
    neither = N - union
    return single(
        prompt=T(f"В классе {ru(N, 'ученик', 'ученика', 'учеников')}. На футбол ходят {a}, на шахматы — {b}, и туда, и туда — {both}. Сколько учеников не ходят ни в одну из этих секций?", f"Сыныпта {N} оқушы. {a} оқушы футболға, {b} оқушы шахматқа, {both} оқушы екеуіне де барады. Бұл секциялардың ешқайсысына бармайтын неше оқушы бар?"),
        correct=str(neither),
        wrongs=[(str(N - a - b) if N - a - b >= 0 else str(neither + both + 1), "formula"), (str(N - a - b + 2 * both) if N - a - b + 2 * both != neither else str(neither + 1), "calc"), (str(union), "condition")],
        steps=[step(f"Ходят хотя бы в одну секцию: ${a} + {b} - {both} = {union}$ (общих учеников считаем один раз).", f"Кемінде бір секцияға баратындар: ${a} + {b} - {both} = {union}$ (ортақ оқушыларды бір рет санаймыз)."),
               step(f"Не ходят: ${N} - {union} = {neither}$.", f"Бармайтындар: ${N} - {union} = {neither}$."),
               step("Ошибка: не вычесть учеников, которых посчитали дважды.", "Қате: екі рет саналған оқушыларды азайтпау.", True)],
        difficulty=2, verify=f"{N}-({a}+{b}-{both})")


def dice(r):
    s = r.randint(3, 11)
    cnt = sum(1 for i in range(1, 7) for j in range(1, 7) if i + j == s)
    val = Fr(cnt, 36)
    return single(
        prompt=T(f"Бросают два игральных кубика. Какова вероятность, что сумма очков равна {s}?", f"Екі ойын сүйегі лақтырылады. Ұпайлар қосындысының {s}-ке тең болу ықтималдығы қандай?"),
        correct=opt(val),
        wrongs=[(opt(Fr(1, 11)) if Fr(1, 11) != val else opt(Fr(1, 12)), "formula"), (opt(Fr(cnt, 12)) if Fr(cnt, 12) != val else opt(Fr(cnt + 1, 36)), "formula"), (opt(Fr(cnt + 1, 36)) if cnt + 1 != cnt else opt(Fr(cnt, 30)), "calc")],
        steps=[step("Всего исходов $6 \\cdot 6 = 36$ (кубики различаем).", "Барлық нәтиже $6 \\cdot 6 = 36$ (сүйектерді ажыратамыз)."),
               step(f"Пар с суммой {s}: " + ", ".join(f"({i}; {s - i})" for i in range(1, 7) if 1 <= s - i <= 6) + f" — всего ${cnt}$. $P = {tex(val)}$.", f"Қосындысы {s} болатын жұптар: " + ", ".join(f"({i}; {s - i})" for i in range(1, 7) if 1 <= s - i <= 6) + f" — барлығы ${cnt}$. $P = {tex(val)}$."),
               step("Ошибка: считать все суммы от 2 до 12 равновероятными.", "Қате: 2-ден 12-ге дейінгі барлық қосындыны тең ықтимал деп есептеу.", True)],
        difficulty=3, verify=f"{cnt}/36")


# ---------- 06 Изменение одной величины от другой ----------

def taxi(r):
    base, per = r.choice([400, 500, 600, 700]), r.choice([100, 120, 150, 180, 200])
    d = r.randint(3, 25)
    val = base + per * d
    return single(
        prompt=T(f"Такси берёт {base} ₸ за посадку и {per} ₸ за каждый километр. Сколько тенге стоит поездка на {d} км?", f"Такси отырғаны үшін {base} ₸ және әр километр үшін {per} ₸ алады. {d} км жолға неше теңге төленеді?"),
        correct=str(val),
        wrongs=[(str(per * d), "condition"), (str((base + per) * d), "formula"), (str(base + per * (d - 1)), "calc")],
        steps=[step(f"Стоимость $C = {base} + {per}d$.", f"Құны $C = {base} + {per}d$."),
               step(f"$C = {base} + {per} \\cdot {d} = {val}$ ₸.", f"$C = {base} + {per} \\cdot {d} = {val}$ ₸."),
               step("Ошибка: забыть плату за посадку или умножить её на километры.", "Қате: отыру ақысын ұмыту немесе оны километрге көбейту.", True)],
        difficulty=1, verify=f"{base}+{per}*{d}")


def linear_table(r):
    k, b = r.choice([2, 3, 4, 5, 6]), r.choice([10, 20, 30, 40, 50])
    x1, x2 = r.sample(range(2, 12), 2)
    x3 = r.randint(13, 30)
    y1, y2, y3 = b + k * x1, b + k * x2, b + k * x3
    return single(
        prompt=T(f"Объём воды в баке растёт равномерно: через {x1} мин в нём было {y1} л, через {x2} мин — {y2} л. Сколько литров будет через {x3} мин?", f"Бактағы су көлемі бірқалыпты өседі: {x1} минуттан кейін онда {y1} л, {x2} минуттан кейін {y2} л болды. {x3} минуттан кейін неше литр болады?"),
        correct=str(y3),
        wrongs=[(opt(Fr(y1 * x3, x1)), "formula"), (str(k * x3), "condition"), (str(y3 + k), "calc")],
        steps=[step(f"За минуту: $\\frac{{{y2} - {y1}}}{{{x2} - {x1}}} = {k}$ л; в начале было ${y1} - {k} \\cdot {x1} = {b}$ л.", f"Бір минутта: $\\frac{{{y2} - {y1}}}{{{x2} - {x1}}} = {k}$ л; басында ${y1} - {k} \\cdot {x1} = {b}$ л болған."),
               step(f"$V = {b} + {k} \\cdot {x3} = {y3}$ л.", f"$V = {b} + {k} \\cdot {x3} = {y3}$ л."),
               step("Ошибка: считать величину прямо пропорциональной времени, хотя в начале бак не был пустым.", "Қате: басында бак бос болмаса да, шаманы уақытқа тура пропорционал деп есептеу.", True)],
        difficulty=2, verify=f"{y1}+({y2}-{y1})/({x2}-{x1})*({x3}-{x1})")


def proportion(r):
    a, P = r.randint(2, 5), r.choice([600, 750, 900, 1200, 1500])
    b = r.randint(a + 1, 10)
    val = Fr(P * b, a)
    if val.denominator != 1:
        raise Skip()
    item = r.choice([("кг яблок", "кг алма"), ("кг картофеля", "кг картоп"), ("л молока", "л сүт")])
    return single(
        prompt=T(f"{a} {item[0]} стоят {P} ₸. Сколько тенге стоят {b} {item[0]}?", f"{a} {item[1]} {P} ₸ тұрады. {b} {item[1]} неше теңге тұрады?"),
        correct=plain(val),
        wrongs=[(opt(Fr(P * a, b)), "formula"), (str(P + b - a), "formula"), (str(P * b), "calc")],
        steps=[step(f"Цена за единицу: ${P} : {a} = {plain(Fr(P, a))}$ ₸.", f"Бір бірліктің бағасы: ${P} : {a} = {plain(Fr(P, a))}$ ₸."),
               step(f"${plain(Fr(P, a))} \\cdot {b} = {plain(val)}$ ₸.", f"${plain(Fr(P, a))} \\cdot {b} = {plain(val)}$ ₸."),
               step("Ошибка: составить обратную пропорцию.", "Қате: кері пропорция құру.", True)],
        difficulty=1, verify=f"{P}/{a}*{b}")


def inverse(r):
    w1, d1 = r.choice([(6, 10), (4, 12), (8, 9), (5, 12), (10, 6), (12, 5), (9, 8)])
    w2 = r.choice([v for v in [2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 20] if (w1 * d1) % v == 0 and v != w1])
    val = w1 * d1 // w2
    return single(
        prompt=T(f"{w1} рабочих делают ремонт школы за {d1} дней. За сколько дней сделают тот же ремонт {w2} рабочих (работают с той же скоростью)?", f"{w1} жұмысшы мектепті {d1} күнде жөндейді. Дәл сондай жылдамдықпен {w2} жұмысшы сол жөндеуді неше күнде бітіреді?"),
        correct=str(val),
        wrongs=[(opt(Fr(d1 * w2, w1)) if Fr(d1 * w2, w1) != val else str(val + 1), "formula"), (str(d1 + w1 - w2) if d1 + w1 - w2 > 0 and d1 + w1 - w2 != val else str(val + 2), "formula"), (str(w1 * d1), "calc")],
        steps=[step(f"Объём работы: ${w1} \\cdot {d1} = {w1*d1}$ «человеко-дней».", f"Жұмыс көлемі: ${w1} \\cdot {d1} = {w1*d1}$ «адам-күн»."),
               step(f"${w1*d1} : {w2} = {val}$ дней.", f"${w1*d1} : {w2} = {val}$ күн."),
               step("Ошибка: считать зависимость прямой — больше рабочих, тем меньше дней.", "Қате: тәуелділікті тура деп есептеу — жұмысшы көп болса, күн аз.", True)],
        difficulty=2, verify=f"{w1}*{d1}/{w2}")


# ---------- 07 Последовательности и таблицы ----------

def matchsticks(r):
    n = r.randint(6, 40)
    val = 3 * n + 1
    return single(
        prompt=T(f"Из спичек выкладывают ряд квадратов: 1 квадрат — 4 спички, 2 квадрата — 7 спичек, 3 квадрата — 10 спичек. Сколько спичек нужно для ряда из {n} квадратов?", f"Сіріңкеден шаршылар қатары құрылады: 1 шаршы — 4 сіріңке, 2 шаршы — 7 сіріңке, 3 шаршы — 10 сіріңке. {n} шаршыға неше сіріңке керек?"),
        correct=str(val),
        wrongs=[(str(4 * n), "formula"), (str(3 * n), "calc"), (str(3 * n + 4), "formula")],
        steps=[step("Каждый новый квадрат добавляет 3 спички: $4, 7, 10, \\dots$ — арифметическая прогрессия, $a_n = 3n + 1$.", "Әр жаңа шаршы 3 сіріңке қосады: $4, 7, 10, \\dots$ — арифметикалық прогрессия, $a_n = 3n + 1$."),
               step(f"$a_{{{n}}} = 3 \\cdot {n} + 1 = {val}$.", f"$a_{{{n}}} = 3 \\cdot {n} + 1 = {val}$."),
               step("Ошибка: считать по 4 спички на квадрат — соседние квадраты делят общую сторону.", "Қате: әр шаршыға 4 сіріңкеден санау — көрші шаршылардың ортақ қабырғасы бар.", True)],
        difficulty=1, verify=f"3*{n}+1")


def savings(r):
    a, d, n = r.choice([500, 1000, 1500, 2000]), r.choice([200, 250, 500]), r.randint(5, 16)
    total = n * (2 * a + (n - 1) * d) // 2
    last = a + (n - 1) * d
    return single(
        prompt=T(f"В первую неделю Данияр отложил {a} ₸, а каждую следующую неделю — на {d} ₸ больше, чем в предыдущую. Сколько тенге он накопит за {n} недель?", f"Данияр бірінші аптада {a} ₸ жинады, ал әр келесі аптада алдыңғысынан {d} ₸ артық жинады. {n} аптада неше теңге жинайды?"),
        correct=str(total),
        wrongs=[(str(last), "condition"), (str(a * n), "formula"), (str(n * (2 * a + n * d) // 2), "formula")],
        steps=[step(f"Суммы по неделям — арифметическая прогрессия: $a_1 = {a}$, $d = {d}$; в {n}-ю неделю ${last}$ ₸.", f"Апталық сомалар — арифметикалық прогрессия: $a_1 = {a}$, $d = {d}$; {n}-аптада ${last}$ ₸."),
               step(f"$S_{{{n}}} = \\frac{{{a} + {last}}}{{2}} \\cdot {n} = {total}$ ₸.", f"$S_{{{n}}} = \\frac{{{a} + {last}}}{{2}} \\cdot {n} = {total}$ ₸."),
               step("Ошибка: ответить суммой последней недели, а не всеми накоплениями.", "Қате: барлық жинағанның орнына соңғы аптаның сомасын беру.", True)],
        difficulty=2, verify=f"(2*{a}+({n}-1)*{d})*{n}/2")


def tariff(r):
    lim, p1, p2 = r.choice([(100, 18, 25), (150, 20, 28), (200, 16, 24), (120, 22, 30)])
    k = r.randint(lim + 20, lim + 200)
    val = lim * p1 + (k - lim) * p2
    return single(
        prompt=T(f"Тариф на электроэнергию: первые {lim} кВт·ч в месяц — по {p1} ₸, всё, что сверх, — по {p2} ₸. Семья израсходовала {k} кВт·ч. Сколько тенге нужно заплатить?", f"Электр қуатының тарифі: айына алғашқы {lim} кВт·сағ — {p1} ₸-ден, одан артығы — {p2} ₸-ден. Отбасы {k} кВт·сағ жұмсады. Неше теңге төлеу керек?"),
        correct=str(val),
        wrongs=[(str(k * p2), "condition"), (str(k * p1), "condition"), (str(lim * p1 + k * p2), "formula")],
        steps=[step(f"Первые {lim} кВт·ч: ${lim} \\cdot {p1} = {lim*p1}$ ₸.", f"Алғашқы {lim} кВт·сағ: ${lim} \\cdot {p1} = {lim*p1}$ ₸."),
               step(f"Сверх лимита ${k - lim}$ кВт·ч: ${k - lim} \\cdot {p2} = {(k - lim)*p2}$ ₸. Итого ${val}$ ₸.", f"Лимиттен артық ${k - lim}$ кВт·сағ: ${k - lim} \\cdot {p2} = {(k - lim)*p2}$ ₸. Барлығы ${val}$ ₸."),
               step("Ошибка: умножить весь расход на один тариф.", "Қате: бүкіл шығынды бір тарифке көбейту.", True)],
        difficulty=3, verify=f"{lim}*{p1}+({k}-{lim})*{p2}")


def doubling(r):
    N0, t = r.choice([50, 100, 200, 300, 500]), r.randint(3, 8)
    val = N0 * 2 ** t
    return single(
        prompt=T(f"Число бактерий удваивается каждый час. Сейчас их {N0}. Сколько их будет через {t} ч?", f"Бактериялар саны әр сағат сайын екі есе артады. Қазір олар {N0}. {t} сағаттан кейін неше болады?"),
        correct=str(val),
        wrongs=[(str(N0 * 2 * t), "formula"), (str(N0 + 2 ** t), "formula"), (str(N0 * 2 ** (t - 1)), "calc")],
        steps=[step(f"Через каждый час — умножение на 2: $N = {N0} \\cdot 2^{{t}}$.", f"Әр сағат сайын — 2-ге көбейту: $N = {N0} \\cdot 2^{{t}}$."),
               step(f"$N = {N0} \\cdot 2^{{{t}}} = {N0} \\cdot {2**t} = {val}$.", f"$N = {N0} \\cdot 2^{{{t}}} = {N0} \\cdot {2**t} = {val}$."),
               step("Ошибка: умножить на $2t$ — рост показательный, а не линейный.", "Қате: $2t$-ға көбейту — өсу сызықтық емес, көрсеткіштік.", True)],
        difficulty=2, verify=f"{N0}*2^{t}")


# ---------- 08 Геометрические задачи ----------

def map_scale(r):
    S = r.choice([10000, 25000, 50000, 100000, 200000, 500000])
    d = r.choice([2, 3, 4, 5, 6, 7, 8, 12])
    km = Fr(S * d, 100000)
    return single(
        prompt=T(f"Масштаб карты 1 : {S}. Расстояние на карте {d} см. Сколько это километров на местности?", f"Картаның масштабы 1 : {S}. Картадағы қашықтық {d} см. Бұл жердегі неше километр?"),
        correct=plain(km),
        wrongs=[(opt(km * 10), "calc"), (opt(km / 10), "calc"), (opt(Fr(S, d * 100000)) if Fr(S, d * 100000) not in (km, km * 10, km / 10) else plain(km + 1), "formula")],
        steps=[step(f"1 см на карте — ${S}$ см на местности, значит ${d}$ см — ${S*d}$ см.", f"Картадағы 1 см — жердегі ${S}$ см, демек ${d}$ см — ${S*d}$ см."),
               step(f"$1 \\text{{ км}} = 100\\,000$ см: ${S*d} : 100\\,000 = {plain(km)}$ км.", f"$1 \\text{{ км}} = 100\\,000$ см: ${S*d} : 100\\,000 = {plain(km)}$ км."),
               step("Ошибка: при переводе сантиметров в километры ошибиться на порядок.", "Қате: сантиметрді километрге айналдырғанда реттен қателесу.", True)],
        difficulty=1, verify=f"{S}*{d}/100000")


def shadow(r):
    h, s = r.choice([(1.5, 2), (2, 3), (1.8, 1.2), (1.6, 2.4), (2, 1.5)])
    h, s = Fr(str(h)), Fr(str(s))
    S = r.choice([6, 9, 12, 15, 18])
    H = h * S / s
    if H.denominator not in (1, 2, 4, 5, 10):
        raise Skip()
    return single(
        prompt=T(f"Человек ростом {plain(h)} м отбрасывает тень длиной {plain(s)} м. В то же время тень дерева равна {S} м. Найдите высоту дерева (в метрах).", f"Бойы {plain(h)} м адамның көлеңкесі {plain(s)} м. Дәл сол уақытта ағаштың көлеңкесі {S} м. Ағаштың биіктігін табыңыз (метрмен)."),
        correct=plain(H),
        wrongs=[(opt(s * S / h), "formula"), (opt(S + h - s), "formula"), (opt(H * 2) if H * 2 != s * S / h else plain(H + 1), "calc")],
        steps=[step("Лучи солнца параллельны — треугольники «предмет — тень» подобны: $\\frac{H}{S} = \\frac{h}{s}$.", "Күн сәулелері параллель — «зат — көлеңке» үшбұрыштары ұқсас: $\\frac{H}{S} = \\frac{h}{s}$."),
               step(f"$H = {S} \\cdot \\frac{{{plain(h)}}}{{{plain(s)}}} = {plain(H)}$ м.", f"$H = {S} \\cdot \\frac{{{plain(h)}}}{{{plain(s)}}} = {plain(H)}$ м."),
               step("Ошибка: перевернуть отношение (тень к росту).", "Қате: қатынасты төңкеру (көлеңкенің бойға қатынасы).", True)],
        difficulty=2, verify=f"{ex(h)}*{S}/{ex(s)}")


def clock_angle(r):
    h = r.randint(1, 11)
    half = r.random() < 0.5
    m = 30 if half else 0
    ang = abs(30 * h - 5.5 * m)
    ang = min(ang, 360 - ang)
    ang = Fr(str(ang))
    wrong = Fr(min(abs(30 * h - 6 * m), 360 - abs(30 * h - 6 * m)))
    return single(
        prompt=T(f"Какой угол (меньший) образуют часовая и минутная стрелки в {h}:{m:02d}?", f"Сағат {h}:{m:02d}-де сағат тілі мен минут тілі қандай (кіші) бұрыш жасайды?"),
        correct=f"{plain(ang)}°",
        wrongs=[(f"{plain(wrong)}°" if wrong != ang else f"{plain(ang + 30)}°", "condition"), (f"{plain(360 - ang)}°", "condition"), (f"{plain(ang + 15)}°" if ang + 15 != wrong else f"{plain(ang + 45)}°", "calc")],
        steps=[step("Часовая стрелка проходит $30^{\\circ}$ за час и $0{,}5^{\\circ}$ за минуту; минутная — $6^{\\circ}$ за минуту.", "Сағат тілі сағатына $30^{\\circ}$, минутына $0{,}5^{\\circ}$; минут тілі минутына $6^{\\circ}$ жүреді."),
               step(f"Часовая: ${30*h} + {plain(Fr(m, 2))} = {plain(Fr(60 * h + m, 2))}^{{\\circ}}$, минутная: ${6*m}^{{\\circ}}$. Угол: ${plain(ang)}^{{\\circ}}$.", f"Сағат тілі: ${30*h} + {plain(Fr(m, 2))} = {plain(Fr(60 * h + m, 2))}^{{\\circ}}$, минут тілі: ${6*m}^{{\\circ}}$. Бұрыш: ${plain(ang)}^{{\\circ}}$."),
               step("Ошибка: забыть, что за полчаса часовая стрелка тоже сдвигается." if half else "Ошибка: дать больший угол вместо меньшего.", "Қате: жарты сағатта сағат тілі де жылжитынын ұмыту." if half else "Қате: кіші бұрыштың орнына үлкенін беру.", True)],
        difficulty=2 if half else 1)


LADDER = [(5, 3, 4), (10, 6, 8), (13, 5, 12), (2.5, 1.5, 2), (6.5, 2.5, 6), (5, 4, 3), (10, 8, 6), (7.5, 4.5, 6)]


def ladder(r):
    L, a, h = r.choice(LADDER)
    L, a, h = Fr(str(L)), Fr(str(a)), Fr(str(h))
    return single(
        prompt=T(f"Лестница длиной {plain(L)} м приставлена к стене. Нижний конец стоит в {plain(a)} м от стены. На какой высоте (в метрах) верхний конец касается стены?", f"Ұзындығы {plain(L)} м саты қабырғаға сүйеніп тұр. Төменгі ұшы қабырғадан {plain(a)} м қашықтықта. Жоғарғы ұшы қабырғаға қандай биіктікте (метрмен) тиеді?"),
        correct=plain(h),
        wrongs=[(opt(L - a), "formula"), (f"√{plain(L*L + a*a)}" if (L * L + a * a).denominator == 1 else plain(L + a), "sign"), (opt(L), "condition")],
        steps=[step("Стена, земля и лестница образуют прямоугольный треугольник, лестница — гипотенуза.", "Қабырға, жер және саты тікбұрышты үшбұрыш құрайды, саты — гипотенуза."),
               step(f"$h = \\sqrt{{{plain(L)}^{{2}} - {plain(a)}^{{2}}}} = \\sqrt{{{plain(L*L - a*a)}}} = {plain(h)}$ м.", f"$h = \\sqrt{{{plain(L)}^{{2}} - {plain(a)}^{{2}}}} = \\sqrt{{{plain(L*L - a*a)}}} = {plain(h)}$ м."),
               step("Ошибка: вычесть длины без квадратов.", "Қате: ұзындықтарды квадраттамай азайту.", True)],
        difficulty=2, verify=f"sqrt({ex(L)}^2-{ex(a)}^2)")


# ---------- 09 Площадь и периметр ----------

def tiles(r):
    a, b = r.choice([3, 4, 5, 6]), r.choice([2, 3, 4, 5])
    t = r.choice([20, 25, 50])
    per_m = (100 // t) ** 2
    val = a * b * per_m
    return single(
        prompt=T(f"Пол кухни — прямоугольник {a} м × {b} м. Сколько квадратных плиток со стороной {t} см нужно, чтобы его покрыть?", f"Ас үйдің едені — {a} м × {b} м тіктөртбұрыш. Оны жабу үшін қабырғасы {t} см болатын неше шаршы плитка керек?"),
        correct=str(val),
        wrongs=[(str(a * b * (100 // t)), "formula"), (str(a * b), "condition"), (str(2 * (a + b) * (100 // t)), "formula")],
        steps=[step(f"Площадь пола ${a} \\cdot {b} = {a*b}$ м².", f"Еден ауданы ${a} \\cdot {b} = {a*b}$ м²."),
               step(f"На 1 м² (100 см × 100 см) помещается ${100 // t} \\cdot {100 // t} = {per_m}$ плиток. Всего ${a*b} \\cdot {per_m} = {val}$.", f"1 м²-ге (100 см × 100 см) ${100 // t} \\cdot {100 // t} = {per_m}$ плитка сыяды. Барлығы ${a*b} \\cdot {per_m} = {val}$."),
               step(f"Ошибка: считать, что в 1 м² ${100 // t}$ плиток — плиток в ряду ${100 // t}$, а рядов тоже ${100 // t}$.", f"Қате: 1 м²-де ${100 // t}$ плитка деп ойлау — қатарда ${100 // t}$ плитка, қатар саны да ${100 // t}$.", True)],
        difficulty=1, verify=f"{a}*{b}*(100/{t})^2")


def fence(r):
    a, b, g = r.randint(10, 40), r.randint(8, 30), r.choice([2, 3, 4])
    val = 2 * (a + b) - g
    return single(
        prompt=T(f"Участок — прямоугольник {a} м × {b} м. Его огораживают забором, оставляя ворота шириной {g} м. Сколько метров забора нужно?", f"Учаске — {a} м × {b} м тіктөртбұрыш. Оны ені {g} м қақпа қалдырып, қоршаумен қоршайды. Неше метр қоршау керек?"),
        correct=str(val),
        wrongs=[(str(2 * (a + b)), "condition"), (str(a * b - g), "formula"), (str(a + b - g), "formula")],
        steps=[step(f"Периметр: $2({a} + {b}) = {2*(a+b)}$ м.", f"Периметрі: $2({a} + {b}) = {2*(a+b)}$ м."),
               step(f"Минус ворота: ${2*(a+b)} - {g} = {val}$ м.", f"Қақпаны азайтамыз: ${2*(a+b)} - {g} = {val}$ м."),
               step("Ошибка: перепутать периметр с площадью или забыть про ворота.", "Қате: периметрді ауданмен шатастыру немесе қақпаны ұмыту.", True)],
        difficulty=1, verify=f"2*({a}+{b})-{g}")


def paint(r):
    w, h = r.choice([4, 5, 6]), r.choice([Fr(5, 2), Fr(27, 10), 3])
    win = r.choice([Fr(3, 2), 2, Fr(12, 5), 3])
    cover = r.choice([5, 6, 8, 10])
    area = w * F(h) - F(win)
    cans = math.ceil(area / cover)
    return single(
        prompt=T(f"Стену {w} м × {plain(h)} м с окном площадью {plain(win)} м² красят краской. 1 литра хватает на {cover} м². Сколько литровых банок нужно купить?", f"Ауданы {plain(win)} м² терезесі бар {w} м × {plain(h)} м қабырғаны сырлайды. 1 литр бояу {cover} м²-ге жетеді. Неше литрлік банка сатып алу керек?"),
        correct=str(cans),
        wrongs=[(str(math.ceil(w * F(h) / cover)) if math.ceil(w * F(h) / cover) != cans else str(cans + 1), "condition"), (str(math.floor(area / cover)) if math.floor(area / cover) != cans else str(cans + 2), "condition"), (str(math.ceil(area)), "formula")],
        steps=[step(f"Площадь для покраски: ${w} \\cdot {plain(h)} - {plain(win)} = {plain(area)}$ м².", f"Сырланатын аудан: ${w} \\cdot {plain(h)} - {plain(win)} = {plain(area)}$ м²."),
               step(f"${plain(area)} : {cover} = {plain(area / cover)}$, округляем вверх: ${cans}$ банок(и).", f"${plain(area)} : {cover} = {plain(area / cover)}$, жоғары қарай дөңгелектейміз: ${cans}$ банка."),
               step("Ошибка: округлить вниз — тогда краски не хватит.", "Қате: төмен қарай дөңгелектеу — онда бояу жетпейді.", True)],
        difficulty=3)


def flowerbed(r):
    R = r.choice([1, Fr(3, 2), 2, Fr(5, 2), 3, 4, 5])
    ask = r.choice(["len", "area"])
    pi = Fr(314, 100)
    val = 2 * pi * F(R) if ask == "len" else pi * F(R) ** 2
    q = ("длину бордюра вокруг клумбы (в метрах)", "клумба айналасындағы жиектің ұзындығын (метрмен)") if ask == "len" else ("площадь клумбы (в м²)", "клумбаның ауданын (м²)")
    return single(
        prompt=T(f"Круглая клумба имеет радиус {plain(R)} м. Найдите {q[0]}. Примите π ≈ 3,14.", f"Дөңгелек клумбаның радиусы {plain(R)} м. {q[1].capitalize()} табыңыз. π ≈ 3,14 деп алыңыз."),
        correct=plain(val),
        wrongs=[(opt(pi * F(R) ** 2 if ask == "len" else 2 * pi * F(R)), "formula"), (opt(pi * F(R)) if pi * F(R) != val else plain(val + 1), "formula"), (opt(4 * pi * F(R) if ask == "len" else pi * 4 * F(R) ** 2), "condition")],
        steps=[step("Длина окружности $C = 2\\pi R$, площадь круга $S = \\pi R^{2}$.", "Шеңбер ұзындығы $C = 2\\pi R$, дөңгелек ауданы $S = \\pi R^{2}$."),
               step(f"Ответ: ${plain(val)}$.", f"Жауабы: ${plain(val)}$."),
               step("Ошибка: перепутать формулы или подставить диаметр вместо радиуса.", "Қате: формулаларды шатастыру немесе радиустың орнына диаметрді қою.", True)],
        difficulty=1, verify=(f"2*3.14*{ex(R)}" if ask == "len" else f"3.14*{ex(R)}^2"))


# ---------- 10 Площадь поверхности тел ----------

def box_wrap(r):
    a, b, c = r.randint(10, 40), r.randint(10, 30), r.randint(5, 20)
    val = 2 * (a * b + b * c + a * c)
    return single(
        prompt=T(f"Коробку в форме прямоугольного параллелепипеда {a} см × {b} см × {c} см нужно обклеить бумагой со всех сторон. Сколько см² бумаги нужно (без запаса)?", f"{a} см × {b} см × {c} см тікбұрышты параллелепипед пішінді қорапты барлық жағынан қағазбен жапсыру керек. Неше см² қағаз керек (артығынсыз)?"),
        correct=str(val),
        wrongs=[(str(a * b * c), "formula"), (str(a * b + b * c + a * c), "condition"), (str(2 * (a * b + b * c)), "condition")],
        steps=[step("У параллелепипеда 6 граней, попарно равных: $S = 2(ab + bc + ac)$.", "Параллелепипедтің 6 жағы бар, жұптасып тең: $S = 2(ab + bc + ac)$."),
               step(f"$S = 2({a*b} + {b*c} + {a*c}) = {val}$ см².", f"$S = 2({a*b} + {b*c} + {a*c}) = {val}$ см²."),
               step("Ошибка: посчитать объём вместо площади поверхности или взять только 3 грани.", "Қате: бет ауданының орнына көлемді есептеу немесе тек 3 жақты алу.", True)],
        difficulty=1, verify=f"2*({a}*{b}+{b}*{c}+{a}*{c})")


def cube_paint(r):
    a = r.choice([Fr(1, 2), 1, Fr(3, 2), 2, Fr(5, 2), 3, 4, Fr(6, 5), Fr(4, 5)])
    val = 5 * F(a) ** 2
    return single(
        prompt=T(f"Деревянный куб с ребром {plain(a)} м стоит на полу. Его красят со всех сторон, кроме нижней. Какую площадь (м²) нужно покрасить?", f"Қыры {plain(a)} м ағаш куб еденде тұр. Оны астыңғы жағынан басқа барлық жағынан сырлайды. Неше м² сырлау керек?"),
        correct=plain(val),
        wrongs=[(opt(6 * F(a) ** 2), "condition"), (opt(4 * F(a) ** 2), "condition"), (opt(F(a) ** 3) if F(a) ** 3 != val else plain(val + 1), "formula")],
        steps=[step(f"Площадь одной грани: ${plain(a)}^{{2}} = {plain(F(a) ** 2)}$ м².", f"Бір жағының ауданы: ${plain(a)}^{{2}} = {plain(F(a) ** 2)}$ м²."),
               step(f"Красим 5 граней: $5 \\cdot {plain(F(a) ** 2)} = {plain(val)}$ м².", f"5 жағын сырлаймыз: $5 \\cdot {plain(F(a) ** 2)} = {plain(val)}$ м²."),
               step("Ошибка: покрасить все 6 граней — нижняя стоит на полу.", "Қате: барлық 6 жағын сырлау — астыңғысы еденде тұр.", True)],
        difficulty=2, verify=f"5*{ex(a)}^2")


def can_label(r):
    R, h = r.choice([3, 4, 5, Fr(7, 2)]), r.choice([10, 11, 12, 15])
    pi = Fr(314, 100)
    val = 2 * pi * F(R) * h
    return single(
        prompt=T(f"Консервная банка — цилиндр радиусом {plain(R)} см и высотой {h} см. Этикетка покрывает всю боковую поверхность. Найдите площадь этикетки (см²), π ≈ 3,14.", f"Консерві банкасы — радиусы {plain(R)} см, биіктігі {h} см цилиндр. Затбелгі бүкіл бүйір бетін жабады. Затбелгінің ауданын табыңыз (см²), π ≈ 3,14."),
        correct=plain(val),
        wrongs=[(opt(pi * F(R) ** 2 * h), "formula"), (opt(pi * F(R) * h), "formula"), (opt(val + 2 * pi * F(R) ** 2), "condition")],
        steps=[step("Боковая поверхность цилиндра: $S = 2\\pi Rh$ (развёртка — прямоугольник).", "Цилиндрдің бүйір беті: $S = 2\\pi Rh$ (жазбасы — тіктөртбұрыш)."),
               step(f"$S = 2 \\cdot 3{{,}}14 \\cdot {plain(R)} \\cdot {h} = {plain(val)}$ см².", f"$S = 2 \\cdot 3{{,}}14 \\cdot {plain(R)} \\cdot {h} = {plain(val)}$ см²."),
               step("Ошибка: посчитать объём или добавить крышки, которых этикетка не покрывает.", "Қате: көлемді есептеу немесе затбелгі жаппайтын қақпақтарды қосу.", True)],
        difficulty=2, verify=f"2*3.14*{ex(R)}*{h}")


def wallpaper(r):
    a, b, h = r.randint(3, 6), r.randint(3, 5), r.choice([Fr(5, 2), Fr(27, 10), 3])
    val = 2 * (a + b) * F(h)
    return single(
        prompt=T(f"Комната имеет размеры {a} м × {b} м, высота потолка {plain(h)} м. Какова площадь всех стен (м²), если не учитывать окна и двери?", f"Бөлменің өлшемдері {a} м × {b} м, төбесінің биіктігі {plain(h)} м. Терезе мен есікті есептемегенде, барлық қабырғаның ауданы қанша (м²)?"),
        correct=plain(val),
        wrongs=[(opt((a + b) * F(h)), "condition"), (opt(a * b * F(h)), "formula"), (opt(val + a * b), "condition")],
        steps=[step(f"Стены — 4 прямоугольника: две по ${a} \\times {plain(h)}$ и две по ${b} \\times {plain(h)}$.", f"Қабырғалар — 4 тіктөртбұрыш: екеуі ${a} \\times {plain(h)}$, екеуі ${b} \\times {plain(h)}$."),
               step(f"$S = 2({a} + {b}) \\cdot {plain(h)} = {plain(val)}$ м².", f"$S = 2({a} + {b}) \\cdot {plain(h)} = {plain(val)}$ м²."),
               step("Ошибка: посчитать только две стены или добавить пол.", "Қате: тек екі қабырғаны есептеу немесе еденді қосу.", True)],
        difficulty=1, verify=f"2*({a}+{b})*{ex(h)}")


TEMPLATES = {
    "lit-numeric": [(shopping_change, 8), (packs_needed, 8), (time_end, 8), (cheaper_pack, 8)],
    "lit-equations-text": [(ages, 8), (tickets, 8), (work_rate, 8), (meeting, 8)],
    "lit-percent-charts": [(discount, 8), (up_down, 8), (pie_chart, 8), (percent_change, 8)],
    "lit-average": [(mean, 8), (median, 8), (range_mode, 8), (mean_missing, 8)],
    "lit-tables-probability": [(prob_simple, 8), (combos, 8), (venn, 8), (dice, 8)],
    "lit-change": [(taxi, 8), (linear_table, 8), (proportion, 8), (inverse, 8)],
    "lit-sequences-tables": [(matchsticks, 8), (savings, 8), (tariff, 8), (doubling, 8)],
    "lit-geometry": [(map_scale, 8), (shadow, 8), (clock_angle, 8), (ladder, 8)],
    "lit-area-perimeter": [(tiles, 8), (fence, 8), (paint, 8), (flowerbed, 8)],
    "lit-surface": [(box_wrap, 8), (cube_paint, 8), (can_label, 8), (wallpaper, 8)],
}
