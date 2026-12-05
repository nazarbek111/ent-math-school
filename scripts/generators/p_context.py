"""Группы «по контексту»: одно общее условие и 5 заданий с одним верным ответом из 4."""
import math
import random
from fractions import Fraction as Fr
from core import *


def pc(v):
    f = round(float(v), 1)
    return str(int(f)) if f == int(f) else f"{f:.1f}".replace(".", ",")


def q(topic, diff, pru, pkz, correct, wrongs, steps, verify=None):
    return (topic, single(prompt=T(pru, pkz), correct=correct, wrongs=wrongs, steps=steps, difficulty=diff, verify=verify))


def S(ru, kz, m=False):
    return step(ru, kz, m)


def ctx_tariff(r):
    F_, G, c = r.choice([2990, 3490, 3990, 4490]), r.choice([10, 15, 20, 25]), r.choice([300, 350, 400, 500])
    U = F_ + c * r.randint(4, 9)
    u = G + r.randint(3, 9)
    B = F_ + c * r.randint(2, 6) + r.randint(10, c - 10)
    stim_ru = f"Тариф мобильной связи «Старт»: абонентская плата {F_} ₸ в месяц, в неё входит {G} ГБ интернета; каждый следующий ГБ стоит {c} ₸. Тариф «Безлимит» стоит {U} ₸ в месяц при любом расходе."
    stim_kz = f"«Старт» мобильді байланыс тарифі: абоненттік төлем айына {F_} ₸, оған {G} ГБ интернет кіреді; әр келесі ГБ {c} ₸ тұрады. «Безлимит» тарифі кез келген шығында айына {U} ₸ тұрады."
    extra = u - G
    cost = F_ + c * extra
    over = (B - F_) // c
    eq = G + Fr(U - F_, c)
    pct = Fr((U - F_) * 100, F_)
    qs = [
        q("analysis-modeling", 1, f"Сколько тенге заплатит за месяц абонент «Старта», израсходовав {u} ГБ?", f"«Старт» абоненті {u} ГБ жұмсаса, айына неше теңге төлейді?",
          str(cost), [(str(F_ + c * u), "condition"), (str(c * extra), "condition"), (str(F_ + c * (extra + 1)), "calc")],
          [S(f"Сверх пакета: ${u} - {G} = {extra}$ ГБ, это ${extra} \\cdot {c} = {c*extra}$ ₸.", f"Пакеттен артық: ${u} - {G} = {extra}$ ГБ, бұл ${extra} \\cdot {c} = {c*extra}$ ₸."),
           S(f"Всего: ${F_} + {c*extra} = {cost}$ ₸.", f"Барлығы: ${F_} + {c*extra} = {cost}$ ₸."),
           S("Ошибка: оплачивать все гигабайты, включая входящие в пакет.", "Қате: пакетке кіретіндерін қоса барлық гигабайтқа төлеу.", True)], f"{F_}+{c}*({u}-{G})"),
        q("analysis-modeling", 2, f"Сколько целых ГБ всего можно израсходовать на «Старте», чтобы заплатить за месяц не больше {B} ₸?", f"Айына {B} ₸-ден артық төлемеу үшін «Старт» тарифінде барлығы неше бүтін ГБ жұмсауға болады?",
          str(G + over), [(str(over), "condition"), (str(G + over + 1), "calc"), (str(B // c), "formula")],
          [S(f"На дополнительные ГБ остаётся ${B} - {F_} = {B - F_}$ ₸, это ${B - F_} : {c}$, целых ${over}$ ГБ.", f"Қосымша ГБ-қа ${B} - {F_} = {B - F_}$ ₸ қалады, бұл ${B - F_} : {c}$, бүтіні ${over}$ ГБ."),
           S(f"Вместе с пакетом: ${G} + {over} = {G + over}$ ГБ.", f"Пакетпен бірге: ${G} + {over} = {G + over}$ ГБ."),
           S("Ошибка: забыть прибавить гигабайты, входящие в пакет.", "Қате: пакетке кіретін гигабайттарды қосуды ұмыту.", True)], f"{G}+({B}-{F_}-{(B - F_) % c})/{c}"),
        q("analysis-modeling", 2, "При каком расходе (ГБ) оплата на обоих тарифах одинакова?", "Қандай шығында (ГБ) екі тарифтегі төлем бірдей болады?",
          opt(eq), [(opt(Fr(U - F_, c)), "condition"), (opt(Fr(U, c)), "formula"), (opt(eq + 1), "calc")],
          [S(f"${F_} + {c}(x - {G}) = {U}$.", f"${F_} + {c}(x - {G}) = {U}$."), S(f"$x - {G} = {tex(Fr(U - F_, c))}$, $x = {tex(eq)}$.", f"$x - {G} = {tex(Fr(U - F_, c))}$, $x = {tex(eq)}$."),
           S("Ошибка: найти только дополнительные ГБ, без пакета.", "Қате: пакетсіз тек қосымша ГБ-ты табу.", True)], f"{G}+({U}-{F_})/{c}"),
        q("analysis-modeling", 1, "На сколько процентов «Безлимит» дороже абонентской платы «Старта»?", "«Безлимит» «Старттың» абоненттік төлемінен неше пайызға қымбат?",
          f"{pc(pct)}%", [(f"{pc(Fr((U - F_) * 100, U))}%", "formula"), (f"{U - F_}%", "condition"), (f"{pc(Fr(U * 100, F_))}%", "formula")],
          [S(f"Разница: ${U} - {F_} = {U - F_}$ ₸.", f"Айырмасы: ${U} - {F_} = {U - F_}$ ₸."), S(f"$\\frac{{{U - F_}}}{{{F_}}} \\cdot 100\\% \\approx {pc(pct)}\\%$.", f"$\\frac{{{U - F_}}}{{{F_}}} \\cdot 100\\% \\approx {pc(pct)}\\%$."),
           S("Ошибка: делить разницу на большую цену — проценты считают от того, с чем сравнивают.", "Қате: айырманы үлкен бағаға бөлу — пайыз салыстырылатын шамадан есептеледі.", True)]),
        q("analysis-modeling", 3, f"Абонент «Старта» за 3 месяца израсходовал {u} ГБ, {G - 2} ГБ и {G + 2*extra} ГБ. Сколько тенге он заплатил за 3 месяца?", f"«Старт» абоненті 3 айда {u} ГБ, {G - 2} ГБ және {G + 2*extra} ГБ жұмсады. Ол 3 айда неше теңге төледі?",
          str(3 * F_ + c * (extra + 2 * extra)), [(str(3 * F_ + c * (extra + 2 * extra - 2)), "condition"), (str(F_ + c * 3 * extra), "condition"), (str(3 * U), "formula")],
          [S(f"Сверх пакета: ${extra}$ ГБ, 0 ГБ (меньше пакета), ${2*extra}$ ГБ.", f"Пакеттен артық: ${extra}$ ГБ, 0 ГБ (пакеттен аз), ${2*extra}$ ГБ."),
           S(f"$3 \\cdot {F_} + {c} \\cdot {3*extra} = {3*F_ + 3*c*extra}$ ₸.", f"$3 \\cdot {F_} + {c} \\cdot {3*extra} = {3*F_ + 3*c*extra}$ ₸."),
           S("Ошибка: считать «отрицательные» гигабайты в месяце, когда пакет не израсходован, — деньги не возвращают.", "Қате: пакет жұмсалмаған айда «теріс» гигабайттарды есептеу — ақша қайтарылмайды.", True)], f"3*{F_}+{c}*3*{extra}"),
    ]
    return stim_ru, stim_kz, qs


def ctx_room(r):
    a, b = r.choice([(5, 4), (6, 4), (6, 5), (4, 3), (7, 5), (5, 3)])
    h = r.choice([Fr(5, 2), Fr(27, 10), 3])
    door = r.choice([Fr(9, 10), 1])
    pack = r.choice([2, Fr(5, 2), 3])
    price = r.choice([6500, 7900, 8900, 9900])
    stim_ru = f"Комната — прямоугольник {a} м × {b} м, высота потолка {plain(h)} м, ширина двери {plain(door)} м. Пол кроют ламинатом: одна упаковка покрывает {plain(pack)} м² и стоит {price} ₸."
    stim_kz = f"Бөлме — {a} м × {b} м тіктөртбұрыш, төбенің биіктігі {plain(h)} м, есіктің ені {plain(door)} м. Еденге ламинат төселеді: бір қаптама {plain(pack)} м² жабады және {price} ₸ тұрады."
    area = a * b
    packs = math.ceil(Fr(area) / F(pack))
    plinth = 2 * (a + b) - F(door)
    walls = 2 * (a + b) * F(h)
    diag = Fr(math.isqrt(a * a + b * b)) if math.isqrt(a * a + b * b) ** 2 == a * a + b * b else None
    qs = [
        q("planimetry-metric", 1, "Найдите площадь пола (м²).", "Еден ауданын табыңыз (м²).", str(area), [(str(2 * (a + b)), "formula"), (str(a + b), "formula"), (str(area * 2), "calc")],
          [S(f"$S = {a} \\cdot {b} = {area}$ м².", f"$S = {a} \\cdot {b} = {area}$ м²."), S("Ошибка: перепутать площадь с периметром.", "Қате: ауданды периметрмен шатастыру.", True)], f"{a}*{b}"),
        q("planimetry-metric", 2, "Сколько упаковок ламината нужно купить?", "Неше қаптама ламинат сатып алу керек?", str(packs),
          [(str(packs - 1) if packs - 1 != area // F(pack) or True else str(packs + 2), "condition"), (str(packs + 1), "calc"), (str(area), "formula")],
          [S(f"${area} : {plain(pack)} = {plain(Fr(area) / F(pack))}$.", f"${area} : {plain(pack)} = {plain(Fr(area) / F(pack))}$."), S(f"Округляем вверх: ${packs}$.", f"Жоғары қарай дөңгелектейміз: ${packs}$."),
           S("Ошибка: округлить вниз — ламината не хватит.", "Қате: төмен дөңгелектеу — ламинат жетпейді.", True)]),
        q("planimetry-metric", 2, "Сколько тенге будет стоить ламинат?", "Ламинат неше теңге тұрады?", str(packs * price),
          [(str(int(Fr(area) / F(pack) * price)) if Fr(area) / F(pack) * price != packs * price else str((packs + 1) * price), "condition"), (str(area * price), "formula"), (str((packs - 1) * price), "condition")],
          [S(f"${packs} \\cdot {price} = {packs*price}$ ₸.", f"${packs} \\cdot {price} = {packs*price}$ ₸."), S("Ошибка: платить за дробное число упаковок — их продают целыми.", "Қате: бөлшек қаптамаға төлеу — олар бүтін сатылады.", True)], f"{packs}*{price}"),
        q("planimetry-metric", 1, "Какой длины (м) нужен плинтус вдоль стен, если у двери его не ставят?", "Есік тұсына қоймағанда, қабырғалар бойымен ұзындығы неше метр плинтус керек?", plain(plinth),
          [(str(2 * (a + b)), "condition"), (plain(a + b - F(door)), "formula"), (str(area), "formula")],
          [S(f"Периметр: $2({a} + {b}) = {2*(a+b)}$ м.", f"Периметр: $2({a} + {b}) = {2*(a+b)}$ м."), S(f"Без двери: ${2*(a+b)} - {plain(door)} = {plain(plinth)}$ м.", f"Есіксіз: ${2*(a+b)} - {plain(door)} = {plain(plinth)}$ м."),
           S("Ошибка: не вычесть ширину двери.", "Қате: есіктің енін азайтпау.", True)], f"2*({a}+{b})-{ex(door)}"),
        q("planimetry-metric", 3, "Найдите площадь всех стен (м²) без учёта окна и двери.", "Терезе мен есікті есептемей, барлық қабырғаның ауданын табыңыз (м²).", plain(walls),
          [(plain((a + b) * F(h)), "condition"), (plain(walls + area), "condition"), (plain(a * b * F(h)), "formula")],
          [S(f"Две стены ${a} \\times {plain(h)}$ и две ${b} \\times {plain(h)}$: $2({a} + {b}) \\cdot {plain(h)} = {plain(walls)}$ м².", f"Екі қабырға ${a} \\times {plain(h)}$ және екеуі ${b} \\times {plain(h)}$: $2({a} + {b}) \\cdot {plain(h)} = {plain(walls)}$ м²."),
           S("Ошибка: посчитать объём комнаты вместо площади стен.", "Қате: қабырғалар ауданының орнына бөлме көлемін есептеу.", True)], f"2*({a}+{b})*{ex(h)}"),
    ]
    return stim_ru, stim_kz, qs


def ctx_trip(r):
    D, cons, price = r.choice([300, 360, 420, 480, 540]), r.choice([6, 7, 8, 9]), r.choice([280, 300, 320])
    v = r.choice([60, 80, 90, 100, 120])
    n = r.choice([2, 3, 4])
    stim_ru = f"Семья едет на машине из Алматы в Балхаш, расстояние в одну сторону — {D} км. Машина тратит {cons} л бензина на 100 км, литр стоит {price} ₸. Средняя скорость — {v} км/ч."
    stim_kz = f"Отбасы Алматыдан Балқашқа көлікпен барады, бір жаққа қашықтық — {D} км. Көлік 100 км-ге {cons} л бензин жұмсайды, литрі {price} ₸. Орташа жылдамдық — {v} км/сағ."
    L = Fr(D * cons, 100)
    cost = L * price
    t = Fr(D, v)
    qs = [
        q("analysis-modeling", 1, "Сколько литров бензина понадобится на дорогу в одну сторону?", "Бір жаққа жолға неше литр бензин керек?", plain(L),
          [(plain(Fr(D, cons)), "formula"), (plain(L * 2), "condition"), (plain(Fr(D * cons, 10)), "calc")],
          [S(f"${D} : 100 \\cdot {cons} = {plain(L)}$ л.", f"${D} : 100 \\cdot {cons} = {plain(L)}$ л."), S("Ошибка: делить расстояние на расход.", "Қате: қашықтықты шығынға бөлу.", True)], f"{D}*{cons}/100"),
        q("analysis-modeling", 1, "Сколько тенге стоит бензин на дорогу туда и обратно?", "Барып-қайтуға бензин неше теңге тұрады?", plain(2 * cost),
          [(plain(cost), "condition"), (plain(2 * cost + price), "calc"), (plain(D * price), "formula")],
          [S(f"Туда и обратно: $2 \\cdot {plain(L)} = {plain(2*L)}$ л.", f"Барып-қайту: $2 \\cdot {plain(L)} = {plain(2*L)}$ л."), S(f"${plain(2*L)} \\cdot {price} = {plain(2*cost)}$ ₸.", f"${plain(2*L)} \\cdot {price} = {plain(2*cost)}$ ₸."),
           S("Ошибка: посчитать только одну сторону.", "Қате: тек бір жағын есептеу.", True)], f"2*{D}*{cons}/100*{price}"),
        q("analysis-modeling", 1, "Сколько часов займёт дорога в одну сторону без остановок?", "Аялдамасыз бір жаққа жол неше сағатқа созылады?", plain(t),
          [(plain(Fr(v, D) * 100), "formula"), (plain(t * 2), "condition"), (plain(t + 1), "calc")],
          [S(f"$t = {D} : {v} = {plain(t)}$ ч.", f"$t = {D} : {v} = {plain(t)}$ сағ."), S("Ошибка: делить скорость на расстояние.", "Қате: жылдамдықты қашықтыққа бөлу.", True)], f"{D}/{v}"),
        q("analysis-modeling", 2, f"Расходы на бензин (туда и обратно) делят поровну на {n} человек. Сколько тенге заплатит каждый?", f"Бензин шығынын (барып-қайту) {n} адамға тең бөледі. Әрқайсысы неше теңге төлейді?", plain(2 * cost / n),
          [(plain(cost / n), "condition"), (plain(2 * cost / (n + 1)), "calc"), (plain(2 * cost * n), "formula")],
          [S(f"${plain(2*cost)} : {n} = {plain(2*cost/n)}$ ₸.", f"${plain(2*cost)} : {n} = {plain(2*cost/n)}$ ₸."), S("Ошибка: делить стоимость дороги только в одну сторону.", "Қате: тек бір жақтағы жол құнын бөлу.", True)], f"2*{D}*{cons}/100*{price}/{n}"),
        q("analysis-modeling", 3, "По дороге туда сделали остановку на 1 час. Какова средняя скорость (км/ч) за всё время пути туда с учётом остановки?", "Барар жолда 1 сағат аялдады. Аялдаманы ескергенде, барар жолдағы орташа жылдамдық қандай (км/сағ)?", plain(Fr(D) / (t + 1)),
          [(str(v), "condition"), (plain(Fr(v * t, t + 1) + 10), "calc"), (plain(Fr(D, t)), "condition") if Fr(D, t) != v else (plain(v - 5), "calc")],
          [S(f"Всё время: ${plain(t)} + 1 = {plain(t + 1)}$ ч.", f"Барлық уақыт: ${plain(t)} + 1 = {plain(t + 1)}$ сағ."), S(f"$v_{{ср}} = {D} : {plain(t + 1)} = {plain(Fr(D) / (t + 1))}$ км/ч.", f"$v_{{орт}} = {D} : {plain(t + 1)} = {plain(Fr(D) / (t + 1))}$ км/сағ."),
           S("Ошибка: не учесть время остановки — средняя скорость считается по всему времени.", "Қате: аялдама уақытын ескермеу — орташа жылдамдық бүкіл уақыт бойынша есептеледі.", True)], f"{D}/({D}/{v}+1)"),
    ]
    return stim_ru, stim_kz, qs


def pick_distinct(correct, cands):
    """Неверные варианты для шаблона: первые три кандидата, не равные верному и не равные друг другу."""
    out, seen = [], {correct}
    for v, trap in cands:
        if v in seen:
            continue
        seen.add(v)
        out.append((plain(v), trap))
        if len(out) == 3:
            return out
    raise Skip("мало различимых вариантов")


def ctx_ball(r):
    v = r.choice([10, 20, 30, 40])
    h0 = r.choice([0, 0, 5, 10])
    stim_ru = f"Мяч бросили вертикально вверх. Его высота (м) через $t$ секунд: $h(t) = {h0 + 0 if h0 else ''}{' + ' if h0 else ''}{v}t - 5t^{{2}}$."
    stim_kz = f"Допты тігінен жоғары лақтырды. Оның $t$ секундтан кейінгі биіктігі (м): $h(t) = {h0 + 0 if h0 else ''}{' + ' if h0 else ''}{v}t - 5t^{{2}}$."
    tmax = Fr(v, 10)
    hmax = h0 + v * tmax - 5 * tmax ** 2
    t1 = r.choice([1, 2]) if v > 10 else Fr(1, 2)
    h1 = h0 + v * F(t1) - 5 * F(t1) ** 2
    land = (Fr(v) + Fr(math.isqrt(v * v + 20 * h0))) / 10 if math.isqrt(v * v + 20 * h0) ** 2 == v * v + 20 * h0 else None
    if land is None:
        raise Skip()
    qs = [
        q("analysis-modeling", 1, f"На какой высоте (м) будет мяч через {plain(t1)} с?", f"{plain(t1)} с-тан кейін доп қандай биіктікте (м) болады?", plain(h1),
          pick_distinct(h1, [(h0 + v * F(t1) + 5 * F(t1) ** 2, "sign"), (v * F(t1), "condition"), (h1 + 5, "calc"), (h1 - 5, "calc"), (h1 + 10, "calc")]),
          [S(f"$h({plain(t1)}) = {h0} + {v} \\cdot {plain(t1)} - 5 \\cdot {plain(F(t1)**2)} = {plain(h1)}$.", f"$h({plain(t1)}) = {h0} + {v} \\cdot {plain(t1)} - 5 \\cdot {plain(F(t1)**2)} = {plain(h1)}$."),
           S("Ошибка: потерять знак у $-5t^{2}$.", "Қате: $-5t^{2}$ таңбасын жоғалту.", True)], f"{h0}+{v}*{ex(t1)}-5*{ex(t1)}^2"),
        q("analysis-modeling", 2, "Через сколько секунд мяч достигнет наибольшей высоты?", "Доп неше секундтан кейін ең үлкен биіктікке жетеді?", plain(tmax),
          [(plain(2 * tmax), "condition"), (plain(Fr(v, 5) * 2), "formula"), (plain(hmax), "condition")],
          [S(f"$h'(t) = {v} - 10t = 0$, $t = {plain(tmax)}$ с.", f"$h'(t) = {v} - 10t = 0$, $t = {plain(tmax)}$ с."), S("Ошибка: дать время падения на землю (оно больше) или саму высоту.", "Қате: жерге құлау уақытын (ол көп) немесе биіктіктің өзін беру.", True)], f"{v}/10"),
        q("analysis-modeling", 2, "Какова наибольшая высота мяча (м)?", "Доптың ең үлкен биіктігі қандай (м)?", plain(hmax),
          [(plain(h0 + v * tmax), "formula"), (plain(tmax), "condition"), (plain(hmax * 2 if hmax * 2 != h0 + v * tmax else hmax * 3), "calc")],
          [S(f"$h({plain(tmax)}) = {h0} + {v} \\cdot {plain(tmax)} - 5 \\cdot {plain(tmax**2)} = {plain(hmax)}$ м.", f"$h({plain(tmax)}) = {h0} + {v} \\cdot {plain(tmax)} - 5 \\cdot {plain(tmax**2)} = {plain(hmax)}$ м."),
           S("Ошибка: забыть вычесть $5t^{2}$.", "Қате: $5t^{2}$-ты азайтуды ұмыту.", True)], f"{h0}+{v}*({v}/10)-5*({v}/10)^2"),
        q("analysis-modeling", 3, "Через сколько секунд мяч упадёт на землю?", "Доп неше секундтан кейін жерге түседі?", plain(land),
          pick_distinct(land, [(tmax, "condition"), (Fr(v, 5), "condition"), (land + 1, "calc"), (land + 2, "calc")]),
          [S(f"$h(t) = 0$: $5t^{{2}} - {v}t - {h0} = 0$.", f"$h(t) = 0$: $5t^{{2}} - {v}t - {h0} = 0$."), S(f"Положительный корень: $t = {plain(land)}$ с.", f"Оң түбірі: $t = {plain(land)}$ с."),
           S("Ошибка: взять время подъёма, а не полного полёта.", "Қате: толық ұшудың емес, көтерілу уақытын алу.", True)], f"({v}+sqrt({v}^2+20*{h0}))/10"),
        q("analysis-modeling", 2, "Какова скорость мяча (м/с) в момент броска?", "Лақтырған сәттегі доптың жылдамдығы қандай (м/с)?", str(v),
          [(str(v - 10), "formula"), ("0", "condition"), (str(2 * v), "calc")],
          [S(f"$v(t) = h'(t) = {v} - 10t$.", f"$v(t) = h'(t) = {v} - 10t$."), S(f"$v(0) = {v}$ м/с.", f"$v(0) = {v}$ м/с."),
           S("Ошибка: подставить $t = 1$ вместо $t = 0$ или ответить скоростью в верхней точке (там она 0).", "Қате: $t = 0$ орнына $t = 1$ қою немесе жоғарғы нүктедегі жылдамдықпен жауап беру (онда ол 0).", True)], f"{v}-10*0"),
    ]
    return stim_ru, stim_kz, qs


def ctx_deposit(r):
    P = r.choice([100000, 200000, 500000, 1000000])
    p = r.choice([10, 12, 14, 15, 16])
    stim_ru = f"Айгерим положила в банк {P} ₸ под {p}% годовых. Проценты начисляются раз в год и прибавляются к вкладу (сложные проценты)."
    stim_kz = f"Айгерим банкке жылдық {p}%-бен {P} ₸ салды. Пайыз жылына бір рет есептеліп, салымға қосылады (күрделі пайыз)."
    q1 = Fr(100 + p, 100)
    y1 = P * q1
    y2 = P * q1 ** 2
    n = next(k for k in range(1, 30) if P * q1 ** k >= 2 * P)
    qs = [
        q("progressions", 1, "Сколько тенге будет на вкладе через 1 год?", "1 жылдан кейін салымда неше теңге болады?", plain(y1),
          [(plain(P * p // 100), "condition"), (plain(P + p), "formula"), (plain(y1 * q1), "calc")],
          [S(f"${P} \\cdot {tex(q1)} = {plain(y1)}$ ₸.", f"${P} \\cdot {tex(q1)} = {plain(y1)}$ ₸."), S("Ошибка: дать только начисленные проценты.", "Қате: тек есептелген пайызды беру.", True)], f"{P}*(1+{p}/100)"),
        q("progressions", 2, "Сколько тенге будет на вкладе через 2 года?", "2 жылдан кейін салымда неше теңге болады?", plain(y2),
          [(plain(P + 2 * P * p // 100), "formula"), (plain(y1), "condition"), (plain(P * Fr(100 + 2 * p, 100) ** 2), "calc")],
          [S(f"Каждый год вклад умножается на ${tex(q1)}$: ${P} \\cdot {tex(q1)}^{{2}} = {plain(y2)}$ ₸.", f"Әр жыл салым ${tex(q1)}$-ге көбейеді: ${P} \\cdot {tex(q1)}^{{2}} = {plain(y2)}$ ₸."),
           S("Ошибка: считать простые проценты — во второй год проценты начисляются и на прошлые проценты.", "Қате: жай пайыз есептеу — екінші жылы өткен пайызға да пайыз есептеледі.", True)], f"{P}*(1+{p}/100)^2"),
        q("progressions", 2, "Сколько тенге процентов начислят за второй год?", "Екінші жылы неше теңге пайыз есептеледі?", plain(y2 - y1),
          [(plain(Fr(P * p, 100)), "formula"), (plain(y2 - P), "condition"), (plain(y2), "condition")],
          [S(f"${plain(y2)} - {plain(y1)} = {plain(y2 - y1)}$ ₸.", f"${plain(y2)} - {plain(y1)} = {plain(y2 - y1)}$ ₸."), S("Ошибка: считать, что каждый год начисляют одинаковую сумму.", "Қате: жыл сайын бірдей сома есептеледі деп ойлау.", True)], f"{P}*(1+{p}/100)^2-{P}*(1+{p}/100)"),
        q("progressions", 1, "Последовательность сумм на вкладе по годам — это прогрессия. Каков её знаменатель?", "Жылдар бойынша салымдағы сомалар тізбегі — прогрессия. Оның еселігі қандай?", plain(q1),
          [(str(p), "condition"), (plain(Fr(p, 100)), "formula"), (plain(Fr(P * p, 100)), "formula")],
          [S(f"Каждый год сумма умножается на $1 + \\frac{{{p}}}{{100}} = {plain(q1)}$ — это геометрическая прогрессия.", f"Әр жыл сома $1 + \\frac{{{p}}}{{100}} = {plain(q1)}$-ге көбейеді — бұл геометриялық прогрессия."),
           S("Ошибка: принять за знаменатель сам процент.", "Қате: еселік ретінде пайыздың өзін алу.", True)], f"1+{p}/100"),
        q("progressions", 3, "Через какое наименьшее число лет вклад впервые станет не меньше удвоенной суммы?", "Ең кемі неше жылдан кейін салым алғаш рет екі еселенген сомадан кем болмайды?", str(n),
          [(str(100 // p), "formula") if 100 // p != n else (str(n + 2), "formula"), (str(n - 1), "condition"), (str(n + 1), "calc")],
          [S(f"Нужно ${tex(q1)}^{{n}} \\ge 2$.", f"${tex(q1)}^{{n}} \\ge 2$ керек."), S(f"${tex(q1)}^{{{n - 1}}} \\approx {round(float(q1 ** (n - 1)), 2)}$, ${tex(q1)}^{{{n}}} \\approx {round(float(q1 ** n), 2)}$, ответ ${n}$.", f"${tex(q1)}^{{{n - 1}}} \\approx {round(float(q1 ** (n - 1)), 2)}$, ${tex(q1)}^{{{n}}} \\approx {round(float(q1 ** n), 2)}$, жауабы ${n}$."),
           S(f"Ошибка: считать по простым процентам ($100 : {p}$).", f"Қате: жай пайыз бойынша есептеу ($100 : {p}$).", True)]),
    ]
    return stim_ru, stim_kz, qs


def ctx_tank(r):
    R, H = r.choice([(5, 10), (10, 12), (5, 8), (10, 15), (4, 10)])
    flow = r.choice([2, 4, 5, 10])
    stim_ru = f"Бак для воды имеет форму цилиндра: радиус основания {R} дм, высота {H} дм ($1$ дм³ $= 1$ л). Примите $\\pi \\approx 3$. Бак наполняют из крана со скоростью {flow} л/мин."
    stim_kz = f"Су багі цилиндр пішінді: табанының радиусы {R} дм, биіктігі {H} дм ($1$ дм³ $= 1$ л). $\\pi \\approx 3$ деп алыңыз. Бакты краннан минутына {flow} л жылдамдықпен толтырады."
    V = 3 * R * R * H
    t = Fr(V, flow)
    lat = 2 * 3 * R * H
    fill = r.choice([Fr(1, 2), Fr(3, 4), Fr(2, 5)])
    level = H * fill
    qs = [
        q("stereo-metric", 1, "Сколько литров вмещает бак?", "Бакқа неше литр су сыяды?", str(V),
          [(str(3 * R * H), "formula"), (str(2 * 3 * R * H), "formula"), (str(3 * (2 * R) ** 2 * H), "condition")],
          [S(f"$V = \\pi R^{{2}}H \\approx 3 \\cdot {R*R} \\cdot {H} = {V}$ дм³ $= {V}$ л.", f"$V = \\pi R^{{2}}H \\approx 3 \\cdot {R*R} \\cdot {H} = {V}$ дм³ $= {V}$ л."), S("Ошибка: подставить диаметр вместо радиуса.", "Қате: радиустың орнына диаметрді қою.", True)], f"3*{R}^2*{H}"),
        q("stereo-metric", 1, "За сколько минут наполнится пустой бак?", "Бос бак неше минутта толады?", plain(t),
          [(plain(Fr(flow * 60, 1)), "formula"), (plain(t / 60), "condition"), (plain(t * 2), "calc")],
          [S(f"${V} : {flow} = {plain(t)}$ мин.", f"${V} : {flow} = {plain(t)}$ мин."), S("Ошибка: перепутать минуты и часы.", "Қате: минут пен сағатты шатастыру.", True)], f"3*{R}^2*{H}/{flow}"),
        q("stereo-metric", 2, "Боковую поверхность бака красят снаружи. Найдите её площадь (дм²).", "Бактың бүйір бетін сыртынан сырлайды. Оның ауданын табыңыз (дм²).", str(lat),
          [(str(V), "formula"), (str(lat + 2 * 3 * R * R), "condition"), (str(3 * R * H), "formula")],
          [S(f"$S_{{бок}} = 2\\pi RH \\approx 2 \\cdot 3 \\cdot {R} \\cdot {H} = {lat}$ дм².", f"$S_{{бүйір}} = 2\\pi RH \\approx 2 \\cdot 3 \\cdot {R} \\cdot {H} = {lat}$ дм²."), S("Ошибка: добавить дно и крышку, которые не красят.", "Қате: сырланбайтын түбі мен қақпағын қосу.", True)], f"2*3*{R}*{H}"),
        q("stereo-metric", 2, f"В бак налили {plain(V * fill)} л. На какой высоте (дм) уровень воды?", f"Бакқа {plain(V * fill)} л құйылды. Су деңгейі қандай биіктікте (дм)?", plain(level),
          [(plain(Fr(V * fill, R * R)), "formula"), (plain(H - level) if H - level != level else plain(level + 1), "condition"), (plain(Fr(V * fill, 3 * R)), "formula")],
          [S(f"$h = \\frac{{V}}{{\\pi R^{{2}}}} \\approx \\frac{{{plain(V*fill)}}}{{3 \\cdot {R*R}}} = {plain(level)}$ дм.", f"$h = \\frac{{V}}{{\\pi R^{{2}}}} \\approx \\frac{{{plain(V*fill)}}}{{3 \\cdot {R*R}}} = {plain(level)}$ дм."), S("Ошибка: забыть множитель $\\pi$.", "Қате: $\\pi$ көбейткішін ұмыту.", True)], f"{ex(V * fill)}/(3*{R}^2)"),
        q("stereo-metric", 3, "Бак заменили на другой: радиус вдвое больше, высота та же. Во сколько раз больше воды он вмещает?", "Бакты басқасына ауыстырды: радиусы екі есе үлкен, биіктігі сол. Ол неше есе көп су сыйғызады?", "4",
          [("2", "formula"), ("8", "formula"), ("6", "calc")],
          [S("Объём пропорционален $R^{2}$: $2^{2} = 4$.", "Көлем $R^{2}$-қа пропорционал: $2^{2} = 4$."), S("Ошибка: считать, что объём растёт как радиус (в 2 раза) или как куб (в 8 раз).", "Қате: көлем радиус сияқты (2 есе) немесе куб сияқты (8 есе) өседі деп ойлау.", True)], "2^2"),
    ]
    return stim_ru, stim_kz, qs


CTX = [(ctx_tariff, "tariff", 2), (ctx_room, "room", 2), (ctx_trip, "trip", 2), (ctx_ball, "ball", 2), (ctx_deposit, "deposit", 2), (ctx_tank, "tank", 2)]


def build_contexts(seed=7):
    r = random.Random(seed)
    contexts, questions = [], []
    for fn, name, n in CTX:
        made, tries = 0, 0
        seen = set()
        while made < n and tries < 200:
            tries += 1
            try:
                sr, sk, qs = fn(r)
            except Skip:
                continue
            if sr in seen:
                continue
            seen.add(sr)
            made += 1
            cid = f"g-ctx-{name}-{made}"
            contexts.append({"id": cid, "stimulusRu": sr, "stimulusKz": sk})
            for i, (topic, qq) in enumerate(qs, 1):
                qid = f"{cid}-{i}"
                qq = {"id": qid, "topic": topic, **qq, "contextId": cid, "source": SOURCE, "reviewNote": REVIEW, "status": "draft"}
                questions.append(shuffle_options(qq, qid))
    return contexts, questions
