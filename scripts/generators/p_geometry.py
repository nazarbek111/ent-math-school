"""Разделы 08–10: планиметрия, стереометрия, векторы в пространстве."""
from fractions import Fraction as Fr
import math
from core import *

PYTH = [(3, 4, 5), (5, 12, 13), (8, 15, 17), (7, 24, 25), (6, 8, 10), (9, 12, 15), (12, 16, 20), (9, 40, 41), (20, 21, 29), (12, 35, 37)]
QUAD = [(1, 2, 2, 3), (2, 3, 6, 7), (1, 4, 8, 9), (4, 4, 7, 9), (2, 6, 9, 11), (6, 6, 7, 11), (3, 4, 12, 13), (2, 10, 11, 15), (1, 12, 12, 17), (8, 9, 12, 17), (2, 5, 14, 15), (4, 8, 8, 12)]


def pi_opt(v):
    v = F(v)
    if v == 0:
        return "0"
    if v.denominator == 1:
        return f"{plain(v)}π" if v != 1 else "π"
    return f"{plain(v.numerator)}π/{v.denominator}"


def fig_triangle(labels_ru, labels_kz, aria_ru, aria_kz):
    """Произвольный треугольник ABC с подписями углов/сторон (список (x, y, текст, anchor))."""
    def svg(labels, aria):
        t = "".join(f'<text x="{x}" y="{y}" class="fig-text" text-anchor="{a}">{s}</text>' for x, y, s, a in labels)
        return (f'<svg viewBox="0 0 240 170" role="img" aria-label="{aria}" xmlns="http://www.w3.org/2000/svg">'
                f'<path d="M30 145 L210 145 L95 30 Z" class="fig-line"/>{t}</svg>')
    return {"ru": svg(labels_ru, aria_ru), "kz": svg(labels_kz, aria_kz)}


def fig_right(a_lbl, b_lbl, c_lbl, aria_ru, aria_kz):
    def svg(aria):
        return (f'<svg viewBox="0 0 220 185" role="img" aria-label="{aria}" xmlns="http://www.w3.org/2000/svg">'
                f'<path d="M40.0 70.0 L40.0 160.0 L160.0 160.0 Z" class="fig-line"/><path d="M52 160 L52 148 L40 148" class="fig-line"/>'
                f'<text x="100.0" y="178.0" class="fig-text" text-anchor="middle">{b_lbl}</text>'
                f'<text x="30.0" y="119.0" class="fig-text" text-anchor="end">{a_lbl}</text>'
                f'<text x="110.0" y="109.0" class="fig-text" text-anchor="start">{c_lbl}</text></svg>')
    return {"ru": svg(aria_ru), "kz": svg(aria_kz)}


def fig_box(a, b, c):
    def svg(aria):
        return (f'<svg viewBox="0 0 240 180" role="img" aria-label="{aria}" xmlns="http://www.w3.org/2000/svg">'
                '<path d="M30 60 L150 60 L150 150 L30 150 Z" class="fig-line"/>'
                '<path d="M30 60 L80 25 L200 25 L150 60 M200 25 L200 115 L150 150" class="fig-line"/>'
                '<path d="M30 150 L200 25" class="fig-line" stroke-dasharray="5 4"/>'
                f'<text x="90" y="168" class="fig-text" text-anchor="middle">{a}</text>'
                f'<text x="186" y="142" class="fig-text" text-anchor="middle">{b}</text>'
                f'<text x="20" y="108" class="fig-text" text-anchor="end">{c}</text>'
                '<text x="122" y="84" class="fig-text" text-anchor="start">d = ?</text></svg>')
    return {"ru": svg(f"Прямоугольный параллелепипед с рёбрами {a}, {b}, {c}"), "kz": svg(f"Қырлары {a}, {b}, {c} болатын тікбұрышты параллелепипед")}


# ================= 08 Планиметрия: фигуры =================

def tri_angle(r):
    a, b = r.randint(20, 100), r.randint(20, 100)
    if a + b >= 170 or a == b:
        raise Skip()
    c = 180 - a - b
    fig = fig_triangle([(46, 138, f"{a}°", "start"), (192, 138, f"{b}°", "end"), (95, 52, "?", "middle"), (24, 160, "A", "end"), (216, 160, "B", "start"), (95, 22, "C", "middle")],
                       [(46, 138, f"{a}°", "start"), (192, 138, f"{b}°", "end"), (95, 52, "?", "middle"), (24, 160, "A", "end"), (216, 160, "B", "start"), (95, 22, "C", "middle")],
                       f"Треугольник ABC: угол A {a}°, угол B {b}°", f"ABC үшбұрышы: A бұрышы {a}°, B бұрышы {b}°")
    return single(
        prompt=T(f"В треугольнике $ABC$ $\\angle A = {a}^{{\\circ}}$, $\\angle B = {b}^{{\\circ}}$. Найдите $\\angle C$.", f"$ABC$ үшбұрышында $\\angle A = {a}^{{\\circ}}$, $\\angle B = {b}^{{\\circ}}$. $\\angle C$ табыңыз."),
        correct=f"{c}°",
        wrongs=[(f"{360 - a - b}°", "formula"), (f"{abs(a - b)}°" if abs(a - b) not in (c, 360 - a - b) else f"{c + 10}°", "calc"), (f"{180 - a}°" if 180 - a != c else f"{c - 10}°", "condition")],
        steps=[
            step("Сумма углов треугольника равна $180^{\\circ}$.", "Үшбұрыш бұрыштарының қосындысы $180^{\\circ}$."),
            step(f"$\\angle C = 180^{{\\circ}} - {a}^{{\\circ}} - {b}^{{\\circ}} = {c}^{{\\circ}}$.", f"$\\angle C = 180^{{\\circ}} - {a}^{{\\circ}} - {b}^{{\\circ}} = {c}^{{\\circ}}$."),
            step("Ошибка: взять сумму углов $360^{\\circ}$ (это для четырёхугольника).", "Қате: бұрыштар қосындысын $360^{\\circ}$ деп алу (бұл төртбұрыш үшін).", True),
        ],
        difficulty=1,
        verify=f"180-{a}-{b}",
        figure=fig,
    )


def parallel_angles(r):
    a = r.choice([x for x in range(25, 156, 5) if x != 90])
    kind = r.choice(["one", "cross", "corr"])
    ans = 180 - a if kind == "one" else a
    names = {"one": ("односторонний", "бір жақты"), "cross": ("накрест лежащий", "айқыш"), "corr": ("соответственный", "сәйкес")}
    nr, nk = names[kind]
    rule = {"one": ("Односторонние углы при параллельных прямых в сумме дают $180^{\\circ}$.", "Параллель түзулердегі бір жақты бұрыштардың қосындысы $180^{\\circ}$."),
            "cross": ("Накрест лежащие углы при параллельных прямых равны.", "Параллель түзулердегі айқыш бұрыштар тең."),
            "corr": ("Соответственные углы при параллельных прямых равны.", "Параллель түзулердегі сәйкес бұрыштар тең.")}[kind]
    other = a if kind == "one" else 180 - a
    return single(
        prompt=T(f"Две параллельные прямые пересечены секущей. Один из углов равен ${a}^{{\\circ}}$. Найдите {nr} с ним угол.", f"Екі параллель түзуді қиюшы қиып өтеді. Бұрыштардың бірі ${a}^{{\\circ}}$. Онымен {nk} бұрышты табыңыз."),
        correct=f"{ans}°",
        wrongs=[(f"{other}°", "formula"), (f"{90 - a if a < 90 else a - 90}°" if (90 - a if a < 90 else a - 90) not in (ans, other) else f"{ans + 10}°", "calc"), (f"{360 - a}°", "formula")],
        steps=[step(*rule), step(f"Ответ: ${ans}^{{\\circ}}$.", f"Жауабы: ${ans}^{{\\circ}}$."),
               step("Ошибка: перепутать пары углов, которые равны, с парами, которые дают в сумме $180^{\\circ}$.", "Қате: тең бұрыштар жұбын қосындысы $180^{\\circ}$ болатын жұппен шатастыру.", True)],
        difficulty=1,
        verify=(f"180-{a}" if kind == "one" else f"{a}*1"),
    )


def polygon_angles(r):
    n = r.choice([5, 6, 8, 9, 10, 12, 15, 18, 20])
    ask = r.choice(["one", "sum"])
    one = Fr(180 * (n - 2), n)
    total = 180 * (n - 2)
    val = one if ask == "one" else total
    q = "каждый угол правильного" if ask == "one" else "сумму углов выпуклого"
    qk = "дұрыс ... әр бұрышын" if ask == "one" else "дөңес ... бұрыштарының қосындысын"
    prompt_kz = (f"Дұрыс {n}-бұрыштың әр бұрышын табыңыз." if ask == "one" else f"Дөңес {n}-бұрыштың бұрыштарының қосындысын табыңыз.")
    return single(
        prompt=T(f"Найдите {q} {n}-угольника.", prompt_kz),
        correct=f"{plain(val)}°",
        wrongs=[(f"{plain(Fr(180 * n, n) if ask == 'one' else 180 * n)}°", "formula"), (f"{plain(Fr(360, n) if ask == 'one' else 360 * (n - 2))}°", "formula"), (f"{plain(val + (10 if ask == 'one' else 180))}°", "calc")],
        steps=[
            step(f"Сумма углов выпуклого $n$-угольника: $180^{{\\circ}}(n - 2) = 180^{{\\circ}} \\cdot {n - 2} = {total}^{{\\circ}}$.", f"Дөңес $n$-бұрыштың бұрыштарының қосындысы: $180^{{\\circ}}(n - 2) = 180^{{\\circ}} \\cdot {n - 2} = {total}^{{\\circ}}$."),
            step(f"У правильного все углы равны: ${total}^{{\\circ}} : {n} = {plain(one)}^{{\\circ}}$." if ask == "one" else f"Ответ: ${total}^{{\\circ}}$.", f"Дұрыс көпбұрыштың барлық бұрышы тең: ${total}^{{\\circ}} : {n} = {plain(one)}^{{\\circ}}$." if ask == "one" else f"Жауабы: ${total}^{{\\circ}}$."),
            step(f"Ошибка: взять ${plain(Fr(360, n))}^{{\\circ}}$ — это внешний угол, а не внутренний." if ask == "one" else "Ошибка: умножить $180^{\\circ}$ на $n$, а не на $n - 2$.",
                 f"Қате: ${plain(Fr(360, n))}^{{\\circ}}$ алу — бұл ішкі емес, сыртқы бұрыш." if ask == "one" else "Қате: $180^{\\circ}$-ты $n - 2$-ге емес, $n$-ге көбейту.", True),
        ],
        difficulty=1 if ask == "sum" else 2,
        verify=(f"180*({n}-2)/{n}" if ask == "one" else f"180*({n}-2)"),
    )


def inscribed_angle(r):
    central = r.choice(range(40, 321, 10))
    ask = r.choice(["insc", "central"])
    if ask == "insc":
        val = Fr(central, 2)
        pr = T(f"Центральный угол $AOB$ равен ${central}^{{\\circ}}$. Найдите вписанный угол $ACB$, опирающийся на ту же дугу $AB$.", f"$AOB$ центрлік бұрышы ${central}^{{\\circ}}$. Сол $AB$ доғасына тірелетін $ACB$ іштей сызылған бұрышын табыңыз.")
        wr = [(f"{central}°", "formula"), (f"{plain(Fr(180 - central, 2)) if central < 180 else plain(Fr(360 - central, 2))}°", "condition"), (f"{2 * central}°" if 2 * central < 720 else f"{central + 20}°", "formula")]
        st = [step("Вписанный угол равен половине центрального, опирающегося на ту же дугу.", "Іштей сызылған бұрыш сол доғаға тірелетін центрлік бұрыштың жартысына тең."),
              step(f"${central}^{{\\circ}} : 2 = {plain(val)}^{{\\circ}}$.", f"${central}^{{\\circ}} : 2 = {plain(val)}^{{\\circ}}$."),
              step("Ошибка: удвоить вместо деления пополам.", "Қате: екіге бөлудің орнына екі еселеу.", True)]
        ver = f"{central}/2"
    else:
        insc = r.choice(range(20, 171, 5))
        val = Fr(2 * insc)
        pr = T(f"Вписанный угол $ACB$ равен ${insc}^{{\\circ}}$. Найдите центральный угол $AOB$, опирающийся на ту же дугу.", f"$ACB$ іштей сызылған бұрышы ${insc}^{{\\circ}}$. Сол доғаға тірелетін $AOB$ центрлік бұрышын табыңыз.")
        wr = [(f"{plain(Fr(insc, 2))}°", "formula"), (f"{insc}°", "formula"), (f"{180 - insc}°" if 180 - insc != 2 * insc else f"{insc + 30}°", "calc")]
        st = [step("Центральный угол вдвое больше вписанного, опирающегося на ту же дугу.", "Центрлік бұрыш сол доғаға тірелетін іштей сызылған бұрыштан екі есе үлкен."),
              step(f"$2 \\cdot {insc}^{{\\circ}} = {2*insc}^{{\\circ}}$.", f"$2 \\cdot {insc}^{{\\circ}} = {2*insc}^{{\\circ}}$."),
              step("Ошибка: разделить пополам вместо удвоения.", "Қате: екі еселеудің орнына екіге бөлу.", True)]
        ver = f"2*{insc}"
    return single(prompt=pr, correct=f"{plain(val)}°", wrongs=wr, steps=st, difficulty=2, verify=ver)


def isosceles(r):
    v = r.choice(range(20, 161, 2))
    base = Fr(180 - v, 2)
    return single(
        prompt=T(f"Угол при вершине равнобедренного треугольника равен ${v}^{{\\circ}}$. Найдите угол при основании.", f"Тең бүйірлі үшбұрыштың төбесіндегі бұрышы ${v}^{{\\circ}}$. Табанындағы бұрышты табыңыз."),
        correct=f"{plain(base)}°",
        wrongs=[(f"{180 - v}°", "formula"), (f"{plain(Fr(v, 2))}°" if Fr(v, 2) != base else f"{plain(base + 5)}°", "formula"), (f"{plain(Fr(360 - v, 2))}°", "calc")],
        steps=[
            step("Углы при основании равнобедренного треугольника равны, сумма всех углов $180^{\\circ}$.", "Тең бүйірлі үшбұрыштың табанындағы бұрыштары тең, барлық бұрыштарының қосындысы $180^{\\circ}$."),
            step(f"$(180^{{\\circ}} - {v}^{{\\circ}}) : 2 = {plain(base)}^{{\\circ}}$.", f"$(180^{{\\circ}} - {v}^{{\\circ}}) : 2 = {plain(base)}^{{\\circ}}$."),
            step("Ошибка: забыть разделить на 2 — углов при основании два.", "Қате: 2-ге бөлуді ұмыту — табандағы бұрыш екеу.", True),
        ],
        difficulty=1,
        verify=f"(180-{v})/2",
    )


# ================= 08 Планиметрия: метрика =================

def pyth(r):
    a, b, c = r.choice(PYTH)
    k = r.choice([1, 1, 2, 3])
    a, b, c = a * k, b * k, c * k
    if c > 90:
        raise Skip()
    ask = r.choice(["hyp", "leg"])
    if ask == "hyp":
        val, given = c, (a, b)
        pr = T(f"Катеты прямоугольного треугольника равны ${a}$ и ${b}$. Найдите гипотенузу.", f"Тікбұрышты үшбұрыштың катеттері ${a}$ және ${b}$. Гипотенузаны табыңыз.")
        wr = [(str(a + b), "formula"), (f"√{abs(b*b - a*a)}" if b != a else "1", "sign"), (str(c + 1), "calc")]
        st = [step(f"$c^{{2}} = {a}^{{2}} + {b}^{{2}} = {a*a} + {b*b} = {c*c}$.", f"$c^{{2}} = {a}^{{2}} + {b}^{{2}} = {a*a} + {b*b} = {c*c}$."), step(f"$c = {c}$.", f"$c = {c}$."),
              step("Ошибка: сложить катеты без квадратов.", "Қате: катеттерді квадраттамай қосу.", True)]
        fig = fig_right(str(a), str(b), "c = ?", f"Прямоугольный треугольник с катетами {a} и {b}", f"Катеттері {a} және {b} тікбұрышты үшбұрыш")
        ver = f"sqrt({a}^2+{b}^2)"
    else:
        val = b
        pr = T(f"Гипотенуза прямоугольного треугольника равна ${c}$, один из катетов — ${a}$. Найдите другой катет.", f"Тікбұрышты үшбұрыштың гипотенузасы ${c}$, бір катеті — ${a}$. Екінші катетін табыңыз.")
        wr = [(str(c - a), "formula"), (f"√{c*c + a*a}", "sign"), (str(b + 1) if b + 1 != c else str(b - 1), "calc")]
        st = [step(f"$b^{{2}} = c^{{2}} - a^{{2}} = {c*c} - {a*a} = {b*b}$.", f"$b^{{2}} = c^{{2}} - a^{{2}} = {c*c} - {a*a} = {b*b}$."), step(f"$b = {b}$.", f"$b = {b}$."),
              step("Ошибка: сложить квадраты вместо вычитания — гипотенуза самая длинная сторона.", "Қате: квадраттарды азайтудың орнына қосу — гипотенуза ең ұзын қабырға.", True)]
        fig = fig_right(str(a), "b = ?", str(c), f"Прямоугольный треугольник: катет {a}, гипотенуза {c}", f"Тікбұрышты үшбұрыш: катеті {a}, гипотенузасы {c}")
        ver = f"sqrt({c}^2-{a}^2)"
    return single(prompt=pr, correct=str(val), wrongs=wr, steps=st, difficulty=1, verify=ver, figure=fig)


def area_trap(r):
    a, b, h = r.randint(3, 20), r.randint(3, 20), r.randint(2, 15)
    if a == b:
        raise Skip()
    val = Fr((a + b) * h, 2)
    return single(
        prompt=T(f"Основания трапеции равны ${a}$ и ${b}$, высота — ${h}$. Найдите площадь трапеции.", f"Трапецияның табандары ${a}$ және ${b}$, биіктігі — ${h}$. Трапецияның ауданын табыңыз."),
        correct=plain(val),
        wrongs=[(plain((a + b) * h), "formula"), (plain(a * b * h // 2) if a * b * h % 2 == 0 else plain(val + 7), "formula"), (plain(Fr(a + b, 2) + h), "calc")],
        steps=[step("$S = \\frac{a + b}{2} \\cdot h$.", "$S = \\frac{a + b}{2} \\cdot h$."), step(f"$S = \\frac{{{a} + {b}}}{{2}} \\cdot {h} = {plain(val)}$.", f"$S = \\frac{{{a} + {b}}}{{2}} \\cdot {h} = {plain(val)}$."),
               step("Ошибка: не разделить сумму оснований на 2.", "Қате: табандар қосындысын 2-ге бөлмеу.", True)],
        difficulty=1,
        verify=f"({a}+{b})/2*{h}",
    )


COS_LAW = [(3, 8, 60, 7), (5, 8, 60, 7), (8, 15, 60, 13), (7, 15, 60, 13), (16, 10, 60, 14), (3, 5, 120, 7), (7, 8, 120, 13), (6, 10, 120, 14), (5, 16, 120, 19), (9, 15, 120, 21), (5, 21, 60, 19), (11, 24, 60, 21)]


def cos_law(r):
    a, b, ang, c = r.choice(COS_LAW)
    k = r.choice([1, 1, 2])
    a, b, c = a * k, b * k, c * k
    if r.random() < 0.5:
        a, b = b, a
    sign = "-" if ang == 60 else "+"
    wrong = int(math.isqrt(a * a + b * b)) if math.isqrt(a * a + b * b) ** 2 == a * a + b * b else None
    return single(
        prompt=T(f"Две стороны треугольника равны ${a}$ и ${b}$, угол между ними — ${ang}^{{\\circ}}$. Найдите третью сторону.", f"Үшбұрыштың екі қабырғасы ${a}$ және ${b}$, олардың арасындағы бұрыш — ${ang}^{{\\circ}}$. Үшінші қабырғасын табыңыз."),
        correct=str(c),
        wrongs=[(f"√{a*a + b*b}" if not wrong else str(wrong), "formula"), (f"√{a*a + b*b + (a*b if ang == 60 else -a*b)}", "sign"), (str(c + 1), "calc")],
        steps=[
            step(f"Теорема косинусов: $c^{{2}} = a^{{2}} + b^{{2}} - 2ab\\cos{ang}^{{\\circ}}$, $\\cos{ang}^{{\\circ}} = {'\\frac{1}{2}' if ang == 60 else '-\\frac{1}{2}'}$.", f"Косинустар теоремасы: $c^{{2}} = a^{{2}} + b^{{2}} - 2ab\\cos{ang}^{{\\circ}}$, $\\cos{ang}^{{\\circ}} = {'\\frac{1}{2}' if ang == 60 else '-\\frac{1}{2}'}$."),
            step(f"$c^{{2}} = {a*a} + {b*b} {sign} {a*b} = {c*c}$, $c = {c}$.", f"$c^{{2}} = {a*a} + {b*b} {sign} {a*b} = {c*c}$, $c = {c}$."),
            step("Ошибка: забыть знак косинуса тупого угла (для $120^{\\circ}$ он отрицательный)." if ang == 120 else "Ошибка: применить теорему Пифагора — угол не прямой.", "Қате: доғал бұрыш косинусының таңбасын ұмыту ($120^{\\circ}$ үшін ол теріс)." if ang == 120 else "Қате: Пифагор теоремасын қолдану — бұрыш тік емес.", True),
        ],
        difficulty=2,
        verify=f"sqrt({a}^2+{b}^2-2*{a}*{b}*cos({ang}*pi/180))",
    )


HERON = [(13, 14, 15, 84), (5, 5, 6, 12), (10, 10, 12, 48), (7, 15, 20, 42), (9, 10, 17, 36), (10, 17, 21, 84), (13, 13, 10, 60), (6, 25, 29, 60), (17, 17, 16, 120), (5, 5, 8, 12), (13, 20, 21, 126), (11, 13, 20, 66), (15, 15, 18, 108)]


def heron(r):
    a, b, c, S = r.choice(HERON)
    p = Fr(a + b + c, 2)
    return single(
        prompt=T(f"Найдите площадь треугольника со сторонами ${a}$, ${b}$ и ${c}$.", f"Қабырғалары ${a}$, ${b}$ және ${c}$ болатын үшбұрыштың ауданын табыңыз."),
        correct=str(S),
        wrongs=[(str(2 * S), "formula"), (plain(Fr(a * b, 2)) if Fr(a * b, 2) != S else str(S + 6), "formula"), (str(S + a), "calc")],
        steps=[
            step(f"Формула Герона: $S = \\sqrt{{p(p - a)(p - b)(p - c)}}$, полупериметр $p = {plain(p)}$.", f"Герон формуласы: $S = \\sqrt{{p(p - a)(p - b)(p - c)}}$, жарты периметр $p = {plain(p)}$."),
            step(f"$S = \\sqrt{{{plain(p)} \\cdot {plain(p - a)} \\cdot {plain(p - b)} \\cdot {plain(p - c)}}} = {S}$.", f"$S = \\sqrt{{{plain(p)} \\cdot {plain(p - a)} \\cdot {plain(p - b)} \\cdot {plain(p - c)}}} = {S}$."),
            step("Ошибка: взять в формуле периметр вместо полупериметра или посчитать $\\frac{ab}{2}$, как будто треугольник прямоугольный.", "Қате: формулада жарты периметрдің орнына периметрді алу немесе үшбұрыш тікбұрышты сияқты $\\frac{ab}{2}$ есептеу.", True),
        ],
        difficulty=3,
        verify=f"sqrt(({a}+{b}+{c})/2*(({a}+{b}+{c})/2-{a})*(({a}+{b}+{c})/2-{b})*(({a}+{b}+{c})/2-{c}))",
    )


def circle(r):
    R = r.randint(2, 15)
    ask = r.choice(["area", "len"])
    val = R * R if ask == "area" else 2 * R
    pr = (T(f"Найдите площадь круга радиуса ${R}$.", f"Радиусы ${R}$ дөңгелектің ауданын табыңыз.") if ask == "area"
          else T(f"Найдите длину окружности радиуса ${R}$.", f"Радиусы ${R}$ шеңбердің ұзындығын табыңыз."))
    return single(
        prompt=pr,
        correct=pi_opt(val),
        wrongs=[(pi_opt(2 * R if ask == "area" else R * R), "formula"), (pi_opt(4 * R * R if ask == "area" else R) if (4 * R * R if ask == "area" else R) != val else pi_opt(val + 1), "formula"), (pi_opt(val + R), "calc")],
        steps=[step("$S = \\pi R^{2}$, $C = 2\\pi R$.", "$S = \\pi R^{2}$, $C = 2\\pi R$."),
               step(f"Ответ: ${pi_opt(val).replace('π', '\\pi')}$.", f"Жауабы: ${pi_opt(val).replace('π', '\\pi')}$."),
               step("Ошибка: перепутать формулы площади и длины окружности или взять диаметр вместо радиуса.", "Қате: аудан мен шеңбер ұзындығының формулаларын шатастыру немесе радиустың орнына диаметрді алу.", True)],
        difficulty=1,
        verify=f"{val}*pi",
    )


def plane_vec(r):
    x1, y1, x2, y2 = (nz(r, -6, 6) for _ in range(4))
    ask = r.choice(["dot", "len"])
    if ask == "dot":
        val = x1 * x2 + y1 * y2
        pr = T(f"Даны векторы $\\vec{{a}}({x1}; {y1})$ и $\\vec{{b}}({x2}; {y2})$. Найдите $\\vec{{a}} \\cdot \\vec{{b}}$.", f"$\\vec{{a}}({x1}; {y1})$ және $\\vec{{b}}({x2}; {y2})$ векторлары берілген. $\\vec{{a}} \\cdot \\vec{{b}}$ табыңыз.")
        wr = [(plain(x1 * y1 + x2 * y2) if x1 * y1 + x2 * y2 != val else plain(val + 3), "formula"), (plain(x1 * x2 - y1 * y2) if y1 * y2 else plain(val + 2), "sign"), (plain(val + 1), "calc")]
        st = [step("$\\vec{a} \\cdot \\vec{b} = x_1x_2 + y_1y_2$.", "$\\vec{a} \\cdot \\vec{b} = x_1x_2 + y_1y_2$."), step(f"${x1} \\cdot ({x2}) + ({y1}) \\cdot ({y2}) = {val}$.", f"${x1} \\cdot ({x2}) + ({y1}) \\cdot ({y2}) = {val}$."),
              step("Ошибка: перемножать координаты одного вектора между собой.", "Қате: бір вектордың координаталарын бір-біріне көбейту.", True)]
        ver = f"({x1})*({x2})+({y1})*({y2})"
    else:
        a, b, c = r.choice(PYTH[:6])
        x1, y1 = a * r.choice([1, -1]), b * r.choice([1, -1])
        val = c
        pr = T(f"Найдите длину вектора $\\vec{{a}}({x1}; {y1})$.", f"$\\vec{{a}}({x1}; {y1})$ векторының ұзындығын табыңыз.")
        wr = [(plain(abs(x1) + abs(y1)), "formula"), (plain(c * c), "formula"), (f"√{abs(a*a - b*b)}" if a != b else "1", "sign")]
        st = [step("$|\\vec{a}| = \\sqrt{x^{2} + y^{2}}$.", "$|\\vec{a}| = \\sqrt{x^{2} + y^{2}}$."), step(f"$\\sqrt{{{a*a} + {b*b}}} = {c}$.", f"$\\sqrt{{{a*a} + {b*b}}} = {c}$."),
              step("Ошибка: забыть извлечь корень или сложить модули координат.", "Қате: түбір шығаруды ұмыту немесе координаталар модульдерін қосу.", True)]
        ver = f"sqrt(({x1})^2+({y1})^2)"
    return single(prompt=pr, correct=plain(val), wrongs=wr, steps=st, difficulty=2, verify=ver)


# ================= 09 Стереометрия =================

def box_diag(r):
    a, b, c, d = r.choice(QUAD)
    k = r.choice([1, 1, 2])
    a, b, c, d = a * k, b * k, c * k, d * k
    e = [a, b, c]
    r.shuffle(e)
    a, b, c = e
    return single(
        prompt=T(f"Рёбра прямоугольного параллелепипеда равны ${a}$, ${b}$ и ${c}$. Найдите его диагональ.", f"Тікбұрышты параллелепипедтің қырлары ${a}$, ${b}$ және ${c}$. Оның диагоналін табыңыз."),
        correct=str(d),
        wrongs=[(str(a + b + c), "formula"), (str(d * d), "formula"), (f"√{a*a + b*b}" if math.isqrt(a*a + b*b) ** 2 != a*a + b*b else str(d + 2), "condition")],
        steps=[step("$d^{2} = a^{2} + b^{2} + c^{2}$.", "$d^{2} = a^{2} + b^{2} + c^{2}$."), step(f"$d^{{2}} = {a*a} + {b*b} + {c*c} = {d*d}$, $d = {d}$.", f"$d^{{2}} = {a*a} + {b*b} + {c*c} = {d*d}$, $d = {d}$."),
               step("Ошибка: найти диагональ грани (два ребра) вместо диагонали параллелепипеда (три ребра).", "Қате: параллелепипед диагоналінің (үш қыр) орнына жақ диагоналін (екі қыр) табу.", True)],
        difficulty=1,
        verify=f"sqrt({a}^2+{b}^2+{c}^2)",
        figure=fig_box(a, b, c),
    )


def cube(r):
    a = r.randint(2, 12)
    ask = r.choice(["diag", "edge_from_S", "V_from_S"])
    if ask == "diag":
        pr = T(f"Ребро куба равно ${a}$. Найдите диагональ куба.", f"Кубтың қыры ${a}$. Кубтың диагоналін табыңыз.")
        corr, wr = f"{a}√3", [(f"{a}√2", "condition"), (str(3 * a), "formula"), (f"{a*a}√3", "calc")]
        st = [step("Диагональ куба $d = a\\sqrt{3}$ (из $d^{2} = a^{2} + a^{2} + a^{2}$).", "Куб диагоналі $d = a\\sqrt{3}$ ($d^{2} = a^{2} + a^{2} + a^{2}$-тан)."), step(f"$d = {a}\\sqrt{{3}}$.", f"$d = {a}\\sqrt{{3}}$."),
              step("Ошибка: дать диагональ грани $a\\sqrt{2}$.", "Қате: жақ диагоналін $a\\sqrt{2}$ беру.", True)]
        ver, d = f"sqrt(3*{a}^2)", 1
    else:
        S = 6 * a * a
        if ask == "edge_from_S":
            pr = T(f"Площадь полной поверхности куба равна ${S}$. Найдите ребро куба.", f"Кубтың толық бетінің ауданы ${S}$. Кубтың қырын табыңыз.")
            corr, wr = str(a), [(f"√{S}" if math.isqrt(S) ** 2 != S else str(a + 1), "formula"), (str(a * a), "condition"), (plain(Fr(S, 4)) if Fr(S, 4) != a else str(a + 2), "formula")]
            st = [step(f"$S = 6a^{{2}}$, $a^{{2}} = {S} : 6 = {a*a}$.", f"$S = 6a^{{2}}$, $a^{{2}} = {S} : 6 = {a*a}$."), step(f"$a = {a}$.", f"$a = {a}$."),
                  step("Ошибка: забыть, что у куба 6 граней.", "Қате: кубтың 6 жағы бар екенін ұмыту.", True)]
            ver, d = f"sqrt({S}/6)", 1
        else:
            pr = T(f"Площадь полной поверхности куба равна ${S}$. Найдите объём куба.", f"Кубтың толық бетінің ауданы ${S}$. Кубтың көлемін табыңыз.")
            corr, wr = str(a ** 3), [(str(a * a), "condition"), (str(S * a), "formula"), (str((a + 1) ** 3), "calc")]
            st = [step(f"$6a^{{2}} = {S}$, $a = {a}$.", f"$6a^{{2}} = {S}$, $a = {a}$."), step(f"$V = a^{{3}} = {a**3}$.", f"$V = a^{{3}} = {a**3}$."),
                  step("Ошибка: дать площадь грани $a^{2}$ вместо объёма.", "Қате: көлемнің орнына жақ ауданын $a^{2}$ беру.", True)]
            ver, d = f"sqrt({S}/6)^3", 2
    return single(prompt=pr, correct=corr, wrongs=wr, steps=st, difficulty=d, verify=ver)


def prism_count(r):
    n = r.randint(3, 12)
    kind = r.choice(["prism", "pyramid"])
    ask = r.choice(["V", "E", "F"])
    if kind == "prism":
        vals = {"V": 2 * n, "E": 3 * n, "F": n + 2}
        name, namek = f"{n}-угольной призмы", f"{n}-бұрышты призманың"
    else:
        vals = {"V": n + 1, "E": 2 * n, "F": n + 1}
        name, namek = f"{n}-угольной пирамиды", f"{n}-бұрышты пирамиданың"
    what = {"V": ("вершин", "төбесі"), "E": ("рёбер", "қыры"), "F": ("граней", "жағы")}[ask]
    val = vals[ask]
    pool = [v for k, v in vals.items() if k != ask and v != val]
    wr = [(str(pool[0]) if pool else str(val + 1), "condition"), (str(val + 1) if str(val + 1) != (str(pool[0]) if pool else "") else str(val + 3), "calc"), (str(val * 2) if val * 2 not in vals.values() else str(val + 2), "formula")]
    return single(
        prompt=T(f"Сколько {what[0]} у {name}?", f"{namek} неше {what[1]} бар?"),
        correct=str(val),
        wrongs=wr,
        steps=[
            step(f"У {name}: вершин ${vals['V']}$, рёбер ${vals['E']}$, граней ${vals['F']}$." , f"{namek}: төбесі ${vals['V']}$, қыры ${vals['E']}$, жағы ${vals['F']}$."),
            step(("Призма: два $n$-угольных основания, $n$ боковых граней; рёбер $n + n + n$." if kind == "prism" else "Пирамида: основание — $n$-угольник, вершина одна; рёбер $n$ в основании и $n$ боковых."),
                 ("Призма: екі $n$-бұрышты табан, $n$ бүйір жақ; қырлары $n + n + n$." if kind == "prism" else "Пирамида: табаны — $n$-бұрыш, төбесі біреу; табанда $n$ қыр және $n$ бүйір қыр.")),
            step("Проверка формулой Эйлера: $В - Р + Г = 2$. Ошибка: забыть основания или вершину.", "Эйлер формуласымен тексеру: $Т - Қ + Ж = 2$. Қате: табандарды немесе төбені ұмыту.", True),
        ],
        difficulty=1 if kind == "pyramid" else 2,
    )


def cylinder(r):
    R, h = r.randint(1, 9), r.randint(2, 12)
    ask = r.choice(["V", "lat"])
    val = R * R * h if ask == "V" else 2 * R * h
    pr = (T(f"Радиус основания цилиндра равен ${R}$, высота — ${h}$. Найдите объём цилиндра.", f"Цилиндр табанының радиусы ${R}$, биіктігі — ${h}$. Цилиндрдің көлемін табыңыз.") if ask == "V"
          else T(f"Радиус основания цилиндра равен ${R}$, высота — ${h}$. Найдите площадь боковой поверхности.", f"Цилиндр табанының радиусы ${R}$, биіктігі — ${h}$. Бүйір бетінің ауданын табыңыз."))
    wr = ([(pi_opt(2 * R * h), "formula"), (pi_opt(R * h), "formula"), (pi_opt(Fr(R * R * h, 3)), "formula")] if ask == "V"
          else [(pi_opt(R * h), "formula"), (pi_opt(R * R * h), "formula"), (pi_opt(2 * R * h + 2 * R * R), "condition")])
    return single(
        prompt=pr, correct=pi_opt(val), wrongs=wr,
        steps=[step("$V = \\pi R^{2}h$, $S_{бок} = 2\\pi Rh$.", "$V = \\pi R^{2}h$, $S_{бүйір} = 2\\pi Rh$."), step(f"Ответ: ${pi_opt(val).replace('π', '\\pi')}$.", f"Жауабы: ${pi_opt(val).replace('π', '\\pi')}$."),
               step("Ошибка: взять формулу конуса (с $\\frac{1}{3}$) или добавить площади оснований к боковой поверхности.", "Қате: конус формуласын ($\\frac{1}{3}$-пен) алу немесе бүйір бетке табан аудандарын қосу.", True)],
        difficulty=1, verify=f"{val}*pi")


def cone(r):
    a, b, c = r.choice(PYTH[:7])
    R, h = (a, b) if r.random() < 0.5 else (b, a)
    l = c
    ask = r.choice(["lat", "V"])
    if ask == "lat":
        val = R * l
        pr = T(f"Радиус основания конуса равен ${R}$, высота — ${h}$. Найдите площадь боковой поверхности конуса.", f"Конус табанының радиусы ${R}$, биіктігі — ${h}$. Конустың бүйір бетінің ауданын табыңыз.")
        wr = [(pi_opt(R * h), "formula"), (pi_opt(R * l + R * R), "condition"), (pi_opt(2 * R * l), "formula")]
        st = [step(f"Образующая: $l = \\sqrt{{{R}^{{2}} + {h}^{{2}}}} = {l}$.", f"Жасаушысы: $l = \\sqrt{{{R}^{{2}} + {h}^{{2}}}} = {l}$."), step(f"$S_{{бок}} = \\pi Rl = {val}\\pi$.", f"$S_{{бүйір}} = \\pi Rl = {val}\\pi$."),
              step("Ошибка: подставить высоту вместо образующей.", "Қате: жасаушының орнына биіктікті қою.", True)]
    else:
        val = Fr(R * R * h, 3)
        pr = T(f"Радиус основания конуса равен ${R}$, образующая — ${l}$. Найдите объём конуса.", f"Конус табанының радиусы ${R}$, жасаушысы — ${l}$. Конустың көлемін табыңыз.")
        wr = [(pi_opt(R * R * h), "formula"), (pi_opt(Fr(R * R * l, 3)), "condition"), (pi_opt(Fr(R * h, 3)), "formula")]
        st = [step(f"Высота: $h = \\sqrt{{{l}^{{2}} - {R}^{{2}}}} = {h}$.", f"Биіктігі: $h = \\sqrt{{{l}^{{2}} - {R}^{{2}}}} = {h}$."), step(f"$V = \\frac{{1}}{{3}}\\pi R^{{2}}h = {pi_opt(val).replace('π', '\\pi')}$.", f"$V = \\frac{{1}}{{3}}\\pi R^{{2}}h = {pi_opt(val).replace('π', '\\pi')}$."),
              step("Ошибки: забыть $\\frac{1}{3}$ или взять образующую вместо высоты.", "Қателер: $\\frac{1}{3}$-ті ұмыту немесе биіктіктің орнына жасаушыны алу.", True)]
    return single(prompt=pr, correct=pi_opt(val), wrongs=wr, steps=st, difficulty=2, verify=f"{ex(val)}*pi")


def sphere(r):
    R = r.randint(1, 9)
    ask = r.choice(["V", "S"])
    val = Fr(4 * R ** 3, 3) if ask == "V" else 4 * R * R
    pr = (T(f"Найдите объём шара радиуса ${R}$.", f"Радиусы ${R}$ шардың көлемін табыңыз.") if ask == "V" else T(f"Найдите площадь сферы радиуса ${R}$.", f"Радиусы ${R}$ сфераның ауданын табыңыз."))
    wr = ([(pi_opt(4 * R ** 3), "formula"), (pi_opt(4 * R * R), "formula"), (pi_opt(Fr(4 * R ** 3, 3) * 8), "condition")] if ask == "V"
          else [(pi_opt(R * R), "formula"), (pi_opt(Fr(4 * R ** 3, 3)), "formula"), (pi_opt(2 * R * R), "calc")])
    return single(prompt=pr, correct=pi_opt(val), wrongs=wr,
                  steps=[step("$V = \\frac{4}{3}\\pi R^{3}$, $S = 4\\pi R^{2}$.", "$V = \\frac{4}{3}\\pi R^{3}$, $S = 4\\pi R^{2}$."),
                         step(f"Ответ: ${pi_opt(val).replace('π', '\\pi')}$.", f"Жауабы: ${pi_opt(val).replace('π', '\\pi')}$."),
                         step("Ошибка: перепутать формулы объёма и площади или подставить диаметр.", "Қате: көлем мен аудан формулаларын шатастыру немесе диаметрді қою.", True)],
                  difficulty=1, verify=f"{ex(val)}*pi")


def scale_ratio(r):
    k = r.choice([2, 3, 4, 5])
    body = r.choice([("шара", "шардың"), ("куба (ребро)", "кубтың (қыры)"), ("конуса (все размеры)", "конустың (барлық өлшемі)")])
    ask = r.choice(["V", "S"])
    val = k ** 3 if ask == "V" else k * k
    what = ("объём", "көлемі") if ask == "V" else ("площадь поверхности", "бетінің ауданы")
    return single(
        prompt=T(f"Линейные размеры {body[0]} увеличили в ${k}$ раза. Во сколько раз увеличится {what[0]}?", f"{body[1]} сызықтық өлшемдерін ${k}$ есе арттырды. {what[1].capitalize()} неше есе артады?"),
        correct=str(val),
        wrongs=[(str(k), "formula"), (str(k * k if ask == "V" else k ** 3), "formula"), (str(3 * k if ask == "V" else 2 * k) if (3 * k if ask == "V" else 2 * k) not in (val, k) else str(val + 1), "calc")],
        steps=[step("При увеличении размеров в $k$ раз площади растут в $k^{2}$, а объёмы — в $k^{3}$ раз.", "Өлшемдер $k$ есе артқанда аудандар $k^{2}$, ал көлемдер $k^{3}$ есе артады."),
               step(f"${k}^{{{3 if ask == 'V' else 2}}} = {val}$.", f"${k}^{{{3 if ask == 'V' else 2}}} = {val}$."),
               step("Ошибка: считать, что объём растёт так же, как размеры.", "Қате: көлем өлшемдер сияқты артады деп ойлау.", True)],
        difficulty=2,
        verify=f"{k}^{3 if ask == 'V' else 2}",
    )


def pyramid_volume(r):
    a, h = r.randint(2, 12), r.randint(3, 15)
    val = Fr(a * a * h, 3)
    return single(
        prompt=T(f"Сторона основания правильной четырёхугольной пирамиды равна ${a}$, высота — ${h}$. Найдите объём пирамиды.", f"Дұрыс төртбұрышты пирамида табанының қабырғасы ${a}$, биіктігі — ${h}$. Пирамиданың көлемін табыңыз."),
        correct=opt(val),
        wrongs=[(opt(a * a * h), "formula"), (opt(Fr(a * h, 3)), "formula"), (opt(Fr(4 * a * h, 3)), "condition")],
        steps=[step("$V = \\frac{1}{3}S_{осн}h$, основание — квадрат: $S_{осн} = a^{2}$.", "$V = \\frac{1}{3}S_{таб}h$, табаны — шаршы: $S_{таб} = a^{2}$."),
               step(f"$V = \\frac{{1}}{{3}} \\cdot {a*a} \\cdot {h} = {plain(val)}$.", f"$V = \\frac{{1}}{{3}} \\cdot {a*a} \\cdot {h} = {plain(val)}$."),
               step("Ошибка: забыть множитель $\\frac{1}{3}$.", "Қате: $\\frac{1}{3}$ көбейткішін ұмыту.", True)],
        difficulty=2, verify=f"{a}^2*{h}/3")


def prism_volume(r):
    a, b, c = r.choice(PYTH[:6])
    h = r.randint(2, 15)
    val = Fr(a * b * h, 2)
    return single(
        prompt=T(f"Основание прямой призмы — прямоугольный треугольник с катетами ${a}$ и ${b}$. Высота призмы ${h}$. Найдите объём призмы.", f"Тік призманың табаны — катеттері ${a}$ және ${b}$ тікбұрышты үшбұрыш. Призманың биіктігі ${h}$. Призманың көлемін табыңыз."),
        correct=plain(val),
        wrongs=[(plain(a * b * h), "formula"), (plain(Fr(a * b * h, 6)), "formula"), (plain(Fr(a * c * h, 2)), "condition")],
        steps=[step(f"Площадь основания: $\\frac{{{a} \\cdot {b}}}{{2}} = {plain(Fr(a*b, 2))}$.", f"Табан ауданы: $\\frac{{{a} \\cdot {b}}}{{2}} = {plain(Fr(a*b, 2))}$."),
               step(f"$V = S_{{осн}} \\cdot h = {plain(Fr(a*b, 2))} \\cdot {h} = {plain(val)}$.", f"$V = S_{{таб}} \\cdot h = {plain(Fr(a*b, 2))} \\cdot {h} = {plain(val)}$."),
               step("Ошибка: умножить катеты без деления на 2 или взять $\\frac{1}{3}$, как у пирамиды.", "Қате: катеттерді 2-ге бөлмей көбейту немесе пирамидадағыдай $\\frac{1}{3}$ алу.", True)],
        difficulty=1, verify=f"{a}*{b}/2*{h}")


# ================= 10 Векторы в пространстве =================

def vtex(v):
    return f"({v[0]}; {v[1]}; {v[2]})"


def vec_len(r):
    a, b, c, d = r.choice(QUAD)
    v = [a * r.choice([1, -1]), b * r.choice([1, -1]), c * r.choice([1, -1])]
    r.shuffle(v)
    return single(
        prompt=T(f"Найдите длину вектора $\\vec{{a}}{vtex(v)}$.", f"$\\vec{{a}}{vtex(v)}$ векторының ұзындығын табыңыз."),
        correct=str(d),
        wrongs=[(str(sum(abs(t) for t in v)), "formula"), (str(d * d), "formula"), (f"√{abs(v[0]**2 + v[1]**2 - v[2]**2)}" if v[0]**2 + v[1]**2 - v[2]**2 != 0 else str(d + 1), "sign")],
        steps=[step("$|\\vec{a}| = \\sqrt{x^{2} + y^{2} + z^{2}}$.", "$|\\vec{a}| = \\sqrt{x^{2} + y^{2} + z^{2}}$."),
               step(f"$\\sqrt{{{v[0]**2} + {v[1]**2} + {v[2]**2}}} = \\sqrt{{{d*d}}} = {d}$.", f"$\\sqrt{{{v[0]**2} + {v[1]**2} + {v[2]**2}}} = \\sqrt{{{d*d}}} = {d}$."),
               step("Ошибка: квадрат отрицательной координаты — положительное число; не вычитать его.", "Қате: теріс координатаның квадраты — оң сан; оны азайтпау.", True)],
        difficulty=1, verify=f"sqrt(({v[0]})^2+({v[1]})^2+({v[2]})^2)")


def vec_lin(r):
    a = [nz(r, -5, 5) for _ in range(3)]
    b = [nz(r, -5, 5) for _ in range(3)]
    k, m = r.choice([2, 3]), r.choice([1, 2])
    res = [k * x - m * y for x, y in zip(a, b)]
    w1 = [k * x + m * y for x, y in zip(a, b)]
    w2 = [k * x - y for x, y in zip(a, b)] if m != 1 else [x - m * y for x, y in zip(a, b)]
    w3 = [k * (x - y) for x, y in zip(a, b)]
    M = "" if m == 1 else str(m)
    fmt = lambda v: "$" + vtex(v) + "$"
    return single(
        prompt=T(f"$\\vec{{a}}{vtex(a)}$, $\\vec{{b}}{vtex(b)}$. Найдите координаты вектора ${k}\\vec{{a}} - {M}\\vec{{b}}$.", f"$\\vec{{a}}{vtex(a)}$, $\\vec{{b}}{vtex(b)}$. ${k}\\vec{{a}} - {M}\\vec{{b}}$ векторының координаталарын табыңыз."),
        correct=fmt(res),
        wrongs=[(fmt(w1), "sign"), (fmt(w2), "formula"), (fmt(w3), "formula")],
        steps=[step("Действия с векторами выполняются покоординатно.", "Векторлармен амалдар координаталар бойынша орындалады."),
               step(f"${k}\\vec{{a}} = {vtex([k*x for x in a])}$, ${M or '1'}\\vec{{b}} = {vtex([m*y for y in b])}$, разность: ${vtex(res)}$.", f"${k}\\vec{{a}} = {vtex([k*x for x in a])}$, ${M or '1'}\\vec{{b}} = {vtex([m*y for y in b])}$, айырмасы: ${vtex(res)}$."),
               step("Ошибка: вычитая отрицательную координату, получить минус вместо плюса.", "Қате: теріс координатаны азайтқанда плюстің орнына минус алу.", True)],
        difficulty=1)


def vec_dot(r):
    a = [nz(r, -6, 6) for _ in range(3)]
    b = [nz(r, -6, 6) for _ in range(3)]
    val = sum(x * y for x, y in zip(a, b))
    return single(
        prompt=T(f"Найдите скалярное произведение векторов $\\vec{{a}}{vtex(a)}$ и $\\vec{{b}}{vtex(b)}$.", f"$\\vec{{a}}{vtex(a)}$ және $\\vec{{b}}{vtex(b)}$ векторларының скаляр көбейтіндісін табыңыз."),
        correct=plain(val),
        wrongs=[(plain(sum(abs(x * y) for x, y in zip(a, b))) if sum(abs(x * y) for x, y in zip(a, b)) != val else plain(val + 4), "sign"), (plain(sum(a) * sum(b)) if sum(a) * sum(b) != val else plain(val + 2), "formula"), (plain(val + 1), "calc")],
        steps=[step("$\\vec{a} \\cdot \\vec{b} = x_1x_2 + y_1y_2 + z_1z_2$.", "$\\vec{a} \\cdot \\vec{b} = x_1x_2 + y_1y_2 + z_1z_2$."),
               step(" + ".join(f"({x}) \\cdot ({y})" for x, y in zip(a, b)).join("$$") + f" $= {val}$.", " + ".join(f"({x}) \\cdot ({y})" for x, y in zip(a, b)).join("$$") + f" $= {val}$."),
               step("Ошибка: потерять знак при умножении отрицательных координат.", "Қате: теріс координаталарды көбейткенде таңбаны жоғалту.", True)],
        difficulty=1, verify="+".join(f"({x})*({y})" for x, y in zip(a, b)))


def vec_perp(r):
    a = [nz(r, -5, 5) for _ in range(3)]
    b1, b2 = nz(r, -5, 5), nz(r, -5, 5)
    rest = a[0] * b1 + a[1] * b2
    if rest % a[2]:
        raise Skip()
    m = -rest // a[2]
    if m == 0:
        raise Skip()
    return single(
        prompt=T(f"При каком $m$ векторы $\\vec{{a}}{vtex(a)}$ и $\\vec{{b}}({b1}; {b2}; m)$ перпендикулярны?", f"$m$-нің қандай мәнінде $\\vec{{a}}{vtex(a)}$ және $\\vec{{b}}({b1}; {b2}; m)$ векторлары перпендикуляр болады?"),
        correct=plain(m),
        wrongs=[(plain(-m), "sign"), (opt(Fr(rest, a[2])) if Fr(rest, a[2]) != -m else plain(m + 1), "sign"), (opt(Fr(-(a[0] + a[1]), a[2])) if Fr(-(a[0] + a[1]), a[2]) not in (m, -m) else plain(m + 2), "formula")],
        steps=[step("Векторы перпендикулярны, когда скалярное произведение равно нулю.", "Векторлардың скаляр көбейтіндісі нөлге тең болғанда олар перпендикуляр."),
               step(f"$({a[0]}) \\cdot ({b1}) + ({a[1]}) \\cdot ({b2}) + ({a[2]})m = 0$: ${rest} + ({a[2]})m = 0$, $m = {m}$.", f"$({a[0]}) \\cdot ({b1}) + ({a[1]}) \\cdot ({b2}) + ({a[2]})m = 0$: ${rest} + ({a[2]})m = 0$, $m = {m}$."),
               step("Ошибка: при переносе слагаемого не сменить знак.", "Қате: қосылғышты көшіргенде таңбаны өзгертпеу.", True)],
        difficulty=2, verify=f"-(({a[0]})*({b1})+({a[1]})*({b2}))/({a[2]})")


def points_dist(r):
    a, b, c, d = r.choice(QUAD)
    A = [r.randint(-5, 5) for _ in range(3)]
    dv = [a * r.choice([1, -1]), b * r.choice([1, -1]), c * r.choice([1, -1])]
    r.shuffle(dv)
    B = [x + y for x, y in zip(A, dv)]
    wrong = sum((x + y) ** 2 for x, y in zip(A, B))
    return single(
        prompt=T(f"Найдите расстояние между точками $A{vtex(A)}$ и $B{vtex(B)}$.", f"$A{vtex(A)}$ және $B{vtex(B)}$ нүктелерінің арақашықтығын табыңыз."),
        correct=str(d),
        wrongs=[(f"√{wrong}" if math.isqrt(wrong) ** 2 != wrong else str(math.isqrt(wrong) + 1), "sign"), (str(d * d), "formula"), (str(sum(abs(t) for t in dv)), "formula")],
        steps=[step("$AB = \\sqrt{(x_2 - x_1)^{2} + (y_2 - y_1)^{2} + (z_2 - z_1)^{2}}$.", "$AB = \\sqrt{(x_2 - x_1)^{2} + (y_2 - y_1)^{2} + (z_2 - z_1)^{2}}$."),
               step(f"Разности координат: ${vtex(dv)}$, $AB = \\sqrt{{{d*d}}} = {d}$.", f"Координаталар айырмасы: ${vtex(dv)}$, $AB = \\sqrt{{{d*d}}} = {d}$."),
               step("Ошибка: складывать координаты точек вместо вычитания.", "Қате: нүктелер координаталарын азайтудың орнына қосу.", True)],
        difficulty=2, verify=f"sqrt(({dv[0]})^2+({dv[1]})^2+({dv[2]})^2)")


def vec_cos(r):
    (a1, a2, a3, la), (b1, b2, b3, lb) = r.choice(QUAD[:8]), r.choice(QUAD[:8])
    av = [a1 * r.choice([1, -1]), a2 * r.choice([1, -1]), a3]
    bv = [b1, b2 * r.choice([1, -1]), b3 * r.choice([1, -1])]
    r.shuffle(av)
    r.shuffle(bv)
    dot = sum(x * y for x, y in zip(av, bv))
    if dot == 0:
        raise Skip()
    val = Fr(dot, la * lb)
    return single(
        prompt=T(f"Найдите косинус угла между векторами $\\vec{{a}}{vtex(av)}$ и $\\vec{{b}}{vtex(bv)}$.", f"$\\vec{{a}}{vtex(av)}$ және $\\vec{{b}}{vtex(bv)}$ векторларының арасындағы бұрыштың косинусын табыңыз."),
        correct=opt(val),
        wrongs=[(opt(-val), "sign"), (opt(Fr(dot, la * la * lb * lb)), "formula"), (opt(Fr(dot, la * la)) if abs(Fr(dot, la * la)) <= 1 and Fr(dot, la * la) not in (val, -val) else opt(val / 2), "formula")],
        steps=[step("$\\cos\\varphi = \\frac{\\vec{a} \\cdot \\vec{b}}{|\\vec{a}| \\cdot |\\vec{b}|}$.", "$\\cos\\varphi = \\frac{\\vec{a} \\cdot \\vec{b}}{|\\vec{a}| \\cdot |\\vec{b}|}$."),
               step(f"$\\vec{{a}} \\cdot \\vec{{b}} = {dot}$, $|\\vec{{a}}| = {la}$, $|\\vec{{b}}| = {lb}$, $\\cos\\varphi = {tex(val)}$.", f"$\\vec{{a}} \\cdot \\vec{{b}} = {dot}$, $|\\vec{{a}}| = {la}$, $|\\vec{{b}}| = {lb}$, $\\cos\\varphi = {tex(val)}$."),
               step("Ошибка: делить на квадраты длин (забыть извлечь корень) или потерять знак скалярного произведения.", "Қате: ұзындықтардың квадраттарына бөлу (түбір шығаруды ұмыту) немесе скаляр көбейтіндінің таңбасын жоғалту.", True)],
        difficulty=3, verify=f"({'+'.join(f'({x})*({y})' for x, y in zip(av, bv))})/(sqrt({'+'.join(f'({x})^2' for x in av)})*sqrt({'+'.join(f'({y})^2' for y in bv)}))")


TEMPLATES = {
    "planimetry-basic": [(tri_angle, 9), (parallel_angles, 8), (polygon_angles, 9), (inscribed_angle, 9), (isosceles, 8)],
    "planimetry-metric": [(pyth, 6), (area_trap, 5), (cos_law, 6), (heron, 7), (circle, 5), (plane_vec, 5)],
    "stereo-basic": [(box_diag, 10), (cube, 10), (prism_count, 14)],
    "stereo-metric": [(cylinder, 6), (cone, 6), (sphere, 6), (scale_ratio, 5), (pyramid_volume, 6), (prism_volume, 5)],
    "vectors-space": [(vec_len, 7), (vec_lin, 6), (vec_dot, 6), (vec_perp, 6), (points_dist, 6), (vec_cos, 6)],
}
