"""Разделы 02–07: уравнения, системы, неравенства, системы неравенств, последовательности, анализ."""
from fractions import Fraction as Fr
import math
import sympy as sp
from core import *

X = sp.Symbol("x")


def iv(a, b, la="(", rb=")"):
    """Промежуток в TeX: a/b — число или None (бесконечность)."""
    A = "-\\infty" if a is None else tex(a)
    B = "+\\infty" if b is None else tex(b)
    if a is None:
        la = "("
    if b is None:
        rb = ")"
    return f"{la}{A}; {B}{rb}"


def ivo(*parts):
    return "$" + " \\cup ".join(parts) + "$"


def parse_iv(text):
    """Обратный разбор промежутка из TeX в sympy-множество (для самопроверки шаблонов)."""
    import re
    s = text.strip("$").replace("\\infty", "oo")
    out = sp.S.EmptySet
    for part in s.split("\\cup"):
        m = re.fullmatch(r"\s*([\(\[])(.+?); (.+?)([\)\]])\s*", part)
        a, b = m.group(2), m.group(3)
        conv = lambda t: sp.sympify(re.sub(r"\\frac\{(-?\d+)\}\{(\d+)\}", r"(\1)/(\2)", t).replace("+oo", "oo"))
        A, B = conv(a), conv(b)
        out = out.union(sp.Interval(A, B, m.group(1) == "(", m.group(4) == ")"))
    return out


def check_set(rel, answer_text, domain=sp.S.Reals):
    got = sp.solveset(rel, X, domain)
    got = got.replace(lambda e: e.is_number and not e.is_Rational, lambda e: sp.nsimplify(sp.simplify(e)))
    want = parse_iv(answer_text)
    if not same_set(got, want):
        raise AssertionError(f"самопроверка: {rel} → {got}, а в ответе {want}")


def same_set(got, want):
    """Сравнение множеств по точкам: концы промежутков ± ε и сетка."""
    pts = [sp.Rational(k, 4) for k in range(-100, 101)]
    for b in want.boundary:
        if b.is_finite:
            pts += [b, b + sp.Rational(1, 10**6), b - sp.Rational(1, 10**6)]
    for p in pts:
        g = got.contains(p)
        g = bool(sp.simplify(g)) if not isinstance(g, bool) else g
        if g != bool(want.contains(p)):
            return False
    return True


# ================= 02 Уравнения =================

def eq_linear(r):
    x0 = nz(r, -9, 9)
    a, c = r.randint(2, 9), r.randint(1, 8)
    if a == c:
        raise Skip()
    b = nz(r, -15, 15)
    d = a * x0 + b - c * x0
    wrong_sign = Fr(d + b, a - c)
    wrong_formula = Fr(d - b, a + c)
    return single(
        prompt=T(f"Решите уравнение ${a}x {sgn(b)} = {c if c != 1 else ''}x {sgn(d)}$.", f"${a}x {sgn(b)} = {c if c != 1 else ''}x {sgn(d)}$ теңдеуін шешіңіз."),
        correct=plain(x0),
        wrongs=[(opt(wrong_sign), "sign"), (opt(wrong_formula), "formula"), (plain(-x0), "sign")],
        steps=[
            step(f"Переносим $x$ влево, числа вправо, меняя знак: ${a}x - {c if c != 1 else ''}x = {tex(d)} {sgn(-b)}$.", f"$x$-ті солға, сандарды оңға таңбасын өзгертіп шығарамыз: ${a}x - {c if c != 1 else ''}x = {tex(d)} {sgn(-b)}$."),
            step(f"${a - c}x = {d - b}$, $x = {tex(Fr(d - b, a - c))}$.", f"${a - c}x = {d - b}$, $x = {tex(Fr(d - b, a - c))}$."),
            step("Ошибка: перенести число через знак «=» и не сменить его знак.", "Қате: санды «=» арқылы шығарғанда таңбасын өзгертпеу.", True),
        ],
        difficulty=1,
        verify=f"(({d})-({b}))/({a}-{c})",
    )


def eq_quadratic_big(r):
    r1, r2 = sorted(r.sample([v for v in range(-9, 10) if v != 0], 2))
    p, q = -(r1 + r2), r1 * r2
    big = r2
    return single(
        prompt=T(f"Найдите больший корень уравнения ${poly([1, p, q])} = 0$.", f"${poly([1, p, q])} = 0$ теңдеуінің үлкен түбірін табыңыз."),
        correct=plain(big),
        wrongs=[(plain(-r1), "sign"), (plain(r1 + r2) if r1 + r2 not in (big, -r1) else plain(big + 1), "formula"), (plain(r1), "condition")],
        steps=[
            step(f"По теореме Виета: $x_1 + x_2 = {-p}$, $x_1 x_2 = {q}$ (или через дискриминант $D = {p*p - 4*q}$).", f"Виет теоремасы бойынша: $x_1 + x_2 = {-p}$, $x_1 x_2 = {q}$ (немесе дискриминант арқылы $D = {p*p - 4*q}$)."),
            step(f"Корни: ${r1}$ и ${r2}$. Больший — ${big}$.", f"Түбірлері: ${r1}$ және ${r2}$. Үлкені — ${big}$."),
            step("Ошибка: взять сумму корней из Виета с неверным знаком ($x_1 + x_2 = -p$).", "Қате: Виет бойынша түбірлер қосындысын қате таңбамен алу ($x_1 + x_2 = -p$).", True),
        ],
        difficulty=1,
        verify=f"(-({p})+sqrt(({p})^2-4*({q})))/2",
    )


def eq_vieta_squares(r):
    r1, r2 = r.sample([v for v in range(-8, 9) if v != 0], 2)
    p, q = -(r1 + r2), r1 * r2
    val = r1 * r1 + r2 * r2
    return single(
        prompt=T(f"$x_1$ и $x_2$ — корни уравнения ${poly([1, p, q])} = 0$. Найдите $x_1^{{2}} + x_2^{{2}}$.", f"$x_1$ және $x_2$ — ${poly([1, p, q])} = 0$ теңдеуінің түбірлері. $x_1^{{2}} + x_2^{{2}}$ табыңыз."),
        correct=plain(val),
        wrongs=[(plain(p * p + 2 * q), "sign"), (plain(p * p - q), "formula"), (plain((r1 + r2) ** 2) if (r1 + r2) ** 2 != val else plain(val + 2), "calc")],
        steps=[
            step(f"По Виету $x_1 + x_2 = {-p}$, $x_1 x_2 = {q}$.", f"Виет бойынша $x_1 + x_2 = {-p}$, $x_1 x_2 = {q}$."),
            step(f"$x_1^{{2}} + x_2^{{2}} = (x_1 + x_2)^{{2}} - 2x_1x_2 = {(r1 + r2) ** 2} - 2 \\cdot ({q}) = {val}$.", f"$x_1^{{2}} + x_2^{{2}} = (x_1 + x_2)^{{2}} - 2x_1x_2 = {(r1 + r2) ** 2} - 2 \\cdot ({q}) = {val}$."),
            step("Ошибка: прибавить $2x_1x_2$ вместо вычитания.", "Қате: $2x_1x_2$-ні азайтудың орнына қосу.", True),
        ],
        difficulty=2,
        verify=f"({r1})^2+({r2})^2",
    )


def eq_rational_odz(r):
    r1, r2 = r.sample([v for v in range(-7, 8) if v != 0], 2)
    p, q = -(r1 + r2), r1 * r2
    return single(
        prompt=T(f"Решите уравнение $\\frac{{{poly([1, p, q])}}}{{x {sgn(-r2)}}} = 0$.", f"$\\frac{{{poly([1, p, q])}}}{{x {sgn(-r2)}}} = 0$ теңдеуін шешіңіз."),
        correct=plain(r1),
        wrongs=[(plain(r2), "odz"), (f"{plain(min(r1, r2))}; {plain(max(r1, r2))}", "odz"), (plain(-r1), "sign")],
        steps=[
            step(f"Дробь равна нулю, когда числитель равен нулю, а знаменатель — нет: $x \\ne {r2}$.", f"Бөлшек алымы нөлге тең, ал бөлімі нөлге тең емес болғанда нөлге тең: $x \\ne {r2}$."),
            step(f"${poly([1, p, q])} = 0$: $x = {r1}$ или $x = {r2}$.", f"${poly([1, p, q])} = 0$: $x = {r1}$ немесе $x = {r2}$."),
            step(f"Корень ${r2}$ обращает знаменатель в ноль — он посторонний. Ответ: ${r1}$.", f"${r2}$ түбірі бөлімді нөлге айналдырады — ол бөгде түбір. Жауабы: ${r1}$.", True),
        ],
        difficulty=2,
        verify=f"(-({p})+sqrt(({p})^2-4*({q})))/2" if r1 > r2 else f"(-({p})-sqrt(({p})^2-4*({q})))/2",
    )


def eq_fraction(r):
    x0, b = r.sample([v for v in range(-8, 9)], 2)
    c = r.choice([2, 3, 4, -2, -3, 5])
    if x0 == b:
        raise Skip()
    a = c * (x0 - b) - x0
    return single(
        prompt=T(f"Решите уравнение $\\frac{{x {sgn(a)}}}{{x {sgn(-b)}}} = {c}$.", f"$\\frac{{x {sgn(a)}}}{{x {sgn(-b)}}} = {c}$ теңдеуін шешіңіз."),
        correct=plain(x0),
        wrongs=[(opt(Fr(a + c * b, c + 1)) if c != -1 else "0", "sign"), (opt(Fr(c * b - a, 1)) , "formula"), (plain(b), "odz")],
        steps=[
            step(f"ОДЗ: $x \\ne {b}$. Умножим обе части на $x {sgn(-b)}$: $x {sgn(a)} = {c}(x {sgn(-b)})$.", f"МЖМ: $x \\ne {b}$. Екі жағын $x {sgn(-b)}$-ке көбейтеміз: $x {sgn(a)} = {c}(x {sgn(-b)})$."),
            step(f"$x {sgn(a)} = {c}x {sgn(-c*b)}$, ${1 - c}x = {-c*b - a}$, $x = {x0}$.", f"$x {sgn(a)} = {c}x {sgn(-c*b)}$, ${1 - c}x = {-c*b - a}$, $x = {x0}$."),
            step(f"Проверка ОДЗ: ${x0} \\ne {b}$ — корень подходит. Ошибка: раскрыть скобку ${c}(x {sgn(-b)})$ и не умножить второе слагаемое.", f"МЖМ тексеру: ${x0} \\ne {b}$ — түбір жарайды. Қате: ${c}(x {sgn(-b)})$ жақшасын ашқанда екінші қосылғышты көбейтпеу.", True),
        ],
        difficulty=2,
        verify=f"(-({c})*({b})-({a}))/(1-({c}))",
    )


def eq_cubic_multi(r):
    roots = r.sample([v for v in range(-5, 6)], 3)
    coefs = [int(c) for c in sp.Poly(sp.prod([X - v for v in roots]), X).all_coeffs()]
    k = r.randint(1, 3)
    shown = r.sample(roots, k)
    others = r.sample([v for v in range(-7, 8) if v not in roots], 6 - k)
    traps = []
    for v in others:
        traps.append("sign" if -v in roots else "calc")
    options = [(plain(v), True, None) for v in shown] + [(plain(v), False, t) for v, t in zip(others, traps)]
    r.shuffle(options)
    expr = "*".join(f"(x-({v}))" for v in roots)
    rs = ", ".join(plain(v) for v in sorted(roots))
    return multiple(
        prompt=T(f"Какие из чисел являются корнями уравнения ${poly(coefs)} = 0$? Выберите все верные ответы.", f"Қай сандар ${poly(coefs)} = 0$ теңдеуінің түбірі болады? Барлық дұрыс жауапты таңдаңыз."),
        options=options,
        steps=[
            step(f"Подбираем корень среди делителей свободного члена ${coefs[-1]}$ и раскладываем многочлен: ${' '.join(f'(x {sgn(-v)})' for v in roots)} = 0$.", f"Бос мүше ${coefs[-1]}$-нің бөлгіштерінен түбір іздеп, көпмүшені жіктейміз: ${' '.join(f'(x {sgn(-v)})' for v in roots)} = 0$."),
            step(f"Корни: {rs}. В списке верные: {', '.join(plain(v) for v in sorted(shown))}.", f"Түбірлері: {rs}. Тізімдегі дұрыстары: {', '.join(plain(v) for v in sorted(shown))}."),
            step("Ошибка: перепутать знак корня — множителю $(x - a)$ соответствует корень $a$, а не $-a$.", "Қате: түбірдің таңбасын шатастыру — $(x - a)$ көбейткішіне $-a$ емес, $a$ түбірі сәйкес.", True),
        ],
        difficulty=2,
        zero=expr,
    )


def eq_match(r):
    pairs, vp, sols = [], [], []
    for _ in range(2):
        x0 = nz(r, -9, 9)
        a = r.randint(2, 7)
        b = nz(r, -20, 20)
        c = a * x0 + b
        left = f"${a}x {sgn(b)} = {c}$"
        pairs.append((left, plain(x0)))
        vp.append((left, f"(({c})-({b}))/{a}"))
        sols.append((x0, a, b, c))
    if sols[0][0] == sols[1][0]:
        raise Skip()
    d = [plain(-sols[0][0]), plain(Fr(sols[1][3] + sols[1][2], sols[1][1])), plain(sols[0][0] + sols[1][0])]
    return matching(
        prompt=T("Установите соответствие: уравнение → его корень.", "Сәйкестікті орнатыңыз: теңдеу → оның түбірі."),
        pairs=pairs,
        distractors=d,
        steps=[step(f"${a}x = {c} {sgn(-b)}$, $x = {x0}$.", f"${a}x = {c} {sgn(-b)}$, $x = {x0}$.") for x0, a, b, c in sols]
        + [step("Ловушка: при переносе слагаемого не сменить знак.", "Тұзақ: қосылғышты көшіргенде таңбаны өзгертпеу.", True)],
        difficulty=1,
        verify_pairs=vp,
    )


TRIG_EQ = [
    ("\\sin x = \\frac{1}{2}", "(-1)^{n}\\frac{\\pi}{6} + \\pi n", "\\pm\\frac{\\pi}{6} + 2\\pi n", "(-1)^{n}\\frac{\\pi}{3} + \\pi n", "\\frac{\\pi}{6} + \\pi n"),
    ("\\sin x = \\frac{\\sqrt{2}}{2}", "(-1)^{n}\\frac{\\pi}{4} + \\pi n", "\\pm\\frac{\\pi}{4} + 2\\pi n", "\\frac{\\pi}{4} + 2\\pi n", "(-1)^{n}\\frac{\\pi}{4} + 2\\pi n"),
    ("\\sin x = \\frac{\\sqrt{3}}{2}", "(-1)^{n}\\frac{\\pi}{3} + \\pi n", "\\pm\\frac{\\pi}{3} + 2\\pi n", "(-1)^{n}\\frac{\\pi}{6} + \\pi n", "\\frac{\\pi}{3} + \\pi n"),
    ("\\cos x = \\frac{1}{2}", "\\pm\\frac{\\pi}{3} + 2\\pi n", "(-1)^{n}\\frac{\\pi}{3} + \\pi n", "\\pm\\frac{\\pi}{6} + 2\\pi n", "\\pm\\frac{\\pi}{3} + \\pi n"),
    ("\\cos x = \\frac{\\sqrt{2}}{2}", "\\pm\\frac{\\pi}{4} + 2\\pi n", "(-1)^{n}\\frac{\\pi}{4} + \\pi n", "\\frac{\\pi}{4} + \\pi n", "\\pm\\frac{3\\pi}{4} + 2\\pi n"),
    ("\\cos x = \\frac{\\sqrt{3}}{2}", "\\pm\\frac{\\pi}{6} + 2\\pi n", "(-1)^{n}\\frac{\\pi}{6} + \\pi n", "\\pm\\frac{\\pi}{3} + 2\\pi n", "\\pm\\frac{\\pi}{6} + \\pi n"),
    ("\\cos x = -\\frac{1}{2}", "\\pm\\frac{2\\pi}{3} + 2\\pi n", "\\pm\\frac{\\pi}{3} + 2\\pi n", "(-1)^{n+1}\\frac{\\pi}{3} + \\pi n", "\\pm\\frac{2\\pi}{3} + \\pi n"),
    ("\\sin x = -\\frac{1}{2}", "(-1)^{n+1}\\frac{\\pi}{6} + \\pi n", "(-1)^{n}\\frac{\\pi}{6} + \\pi n", "\\pm\\frac{2\\pi}{3} + 2\\pi n", "-\\frac{\\pi}{6} + \\pi n"),
    ("\\operatorname{tg} x = 1", "\\frac{\\pi}{4} + \\pi n", "\\frac{\\pi}{4} + 2\\pi n", "\\pm\\frac{\\pi}{4} + 2\\pi n", "-\\frac{\\pi}{4} + \\pi n"),
    ("\\operatorname{tg} x = \\sqrt{3}", "\\frac{\\pi}{3} + \\pi n", "\\frac{\\pi}{6} + \\pi n", "\\frac{\\pi}{3} + 2\\pi n", "\\pm\\frac{\\pi}{3} + \\pi n"),
    ("\\operatorname{tg} x = -1", "-\\frac{\\pi}{4} + \\pi n", "\\frac{\\pi}{4} + \\pi n", "-\\frac{\\pi}{4} + 2\\pi n", "\\pm\\frac{3\\pi}{4} + 2\\pi n"),
    ("\\sin x = 1", "\\frac{\\pi}{2} + 2\\pi n", "\\frac{\\pi}{2} + \\pi n", "\\pi n", "\\pi + 2\\pi n"),
    ("\\cos x = 0", "\\frac{\\pi}{2} + \\pi n", "\\pi n", "\\frac{\\pi}{2} + 2\\pi n", "2\\pi n"),
    ("\\sin x = 0", "\\pi n", "\\frac{\\pi}{2} + \\pi n", "2\\pi n", "\\frac{\\pi}{2} + 2\\pi n"),
    ("\\cos x = -1", "\\pi + 2\\pi n", "\\pi n", "-\\frac{\\pi}{2} + 2\\pi n", "2\\pi n"),
]
TRAP_ORDER = ["formula", "calc", "formula"]


def trig_eq_basic(r):
    e, ok, w1, w2, w3 = r.choice(TRIG_EQ)
    nz_ = ", n \\in \\mathbb{Z}"
    return single(
        prompt=T(f"Решите уравнение ${e}$.", f"${e}$ теңдеуін шешіңіз."),
        correct=f"$x = {ok}{nz_}$",
        wrongs=[(f"$x = {w1}{nz_}$", "formula"), (f"$x = {w2}{nz_}$", "calc"), (f"$x = {w3}{nz_}$", "formula")],
        steps=[
            step("Для $\\sin x = a$: $x = (-1)^{n}\\arcsin a + \\pi n$; для $\\cos x = a$: $x = \\pm\\arccos a + 2\\pi n$; для $\\operatorname{tg} x = a$: $x = \\operatorname{arctg} a + \\pi n$ (частные случаи $0, \\pm 1$ — свои формулы).",
                 "$\\sin x = a$ үшін: $x = (-1)^{n}\\arcsin a + \\pi n$; $\\cos x = a$ үшін: $x = \\pm\\arccos a + 2\\pi n$; $\\operatorname{tg} x = a$ үшін: $x = \\operatorname{arctg} a + \\pi n$ (дербес жағдайлар $0, \\pm 1$ — өз формулалары)."),
            step(f"Ответ: $x = {ok}{nz_}$.", f"Жауабы: $x = {ok}{nz_}$."),
            step("Ошибка: перепутать формулы для синуса и косинуса или период ($\\pi n$ и $2\\pi n$).", "Қате: синус пен косинус формулаларын немесе периодты ($\\pi n$ және $2\\pi n$) шатастыру.", True),
        ],
        difficulty=1,
    )


def trig_count_roots(r):
    f = r.choice(["sin", "cos"])
    k = r.randint(2, 6)
    if f == "sin":
        cnt = k + 1
        why = f"Корни $x = \\pi n$: $0, \\pi, \\dots, {k}\\pi$ — это ${k} + 1$ точек."
        whyk = f"Түбірлері $x = \\pi n$: $0, \\pi, \\dots, {k}\\pi$ — ${k} + 1$ нүкте."
    else:
        cnt = k
        why = f"Корни $x = \\frac{{\\pi}}{{2}} + \\pi n$: $\\frac{{\\pi}}{{2}}, \\frac{{3\\pi}}{{2}}, \\dots$ — по одному на каждом отрезке длины $\\pi$, всего ${k}$."
        whyk = f"Түбірлері $x = \\frac{{\\pi}}{{2}} + \\pi n$: $\\frac{{\\pi}}{{2}}, \\frac{{3\\pi}}{{2}}, \\dots$ — ұзындығы $\\pi$ әр кесіндіде біреуден, барлығы ${k}$."
    return single(
        prompt=T(f"Сколько корней имеет уравнение $\\{f} x = 0$ на отрезке $[0; {k}\\pi]$?", f"$\\{f} x = 0$ теңдеуінің $[0; {k}\\pi]$ кесіндісінде неше түбірі бар?"),
        correct=plain(cnt),
        wrongs=[(plain(cnt - 1) if cnt - 1 > 0 else plain(cnt + 2), "condition"), (plain(2 * k), "formula"), (plain(cnt + 1), "calc")],
        steps=[
            step(why, whyk),
            step("Ошибка: забыть, что концы отрезка входят (квадратные скобки).", "Қате: кесіндінің ұштары кіретінін ұмыту (тік жақшалар).", True),
        ],
        difficulty=2,
        verify=f"{k}+1" if f == "sin" else f"{k}*1",
    )


def irr_simple(r):
    a = r.choice([1, 2, 3, 4, 5])
    c = r.randint(2, 8)
    x0 = nz(r, -10, 15)
    b = c * c - a * x0
    A = "" if a == 1 else str(a)
    return single(
        prompt=T(f"Решите уравнение $\\sqrt{{{A}x {sgn(b)}}} = {c}$.", f"$\\sqrt{{{A}x {sgn(b)}}} = {c}$ теңдеуін шешіңіз."),
        correct=plain(x0),
        wrongs=[(opt(Fr(c - b, a)), "formula"), (opt(Fr(c * c + b, a)), "sign"), (opt(Fr(c * c, a)), "calc")],
        steps=[
            step(f"Возводим обе части в квадрат: ${A}x {sgn(b)} = {c*c}$.", f"Екі жағын квадраттаймыз: ${A}x {sgn(b)} = {c*c}$."),
            step(f"${A}x = {c*c - b}$, $x = {x0}$. Проверка: $\\sqrt{{{c*c}}} = {c}$ — верно.", f"${A}x = {c*c - b}$, $x = {x0}$. Тексеру: $\\sqrt{{{c*c}}} = {c}$ — дұрыс."),
            step("Ошибка: не возвести правую часть в квадрат.", "Қате: оң жағын квадраттамау.", True),
        ],
        difficulty=1,
        verify=f"({c}^2-({b}))/{a}",
    )


def irr_extraneous(r):
    root, c = r.randint(-3, 8), r.randint(-4, 4)
    if root + c < 0:
        raise Skip()
    a = (root + c) ** 2 - root
    other = (1 - 2 * c) - root
    if other == root or other + c >= 0 or other + a < 0:
        raise Skip()
    lhs, rhs = f"\\sqrt{{x {sgn(a)}}}" if a else "\\sqrt{x}", f"x {sgn(c)}" if c else "x"
    sols = sp.solve(sp.Eq(sp.sqrt(X + a), X + c), X)
    if sols != [root]:
        raise Skip()
    lo, hi = min(root, other), max(root, other)
    return single(
        prompt=T(f"Решите уравнение ${lhs} = {rhs}$.", f"${lhs} = {rhs}$ теңдеуін шешіңіз."),
        correct=plain(root),
        wrongs=[(plain(other), "odz"), (f"{plain(lo)}; {plain(hi)}", "odz"), (plain(-root) if -root not in (root, other) else plain(root + 2), "sign")],
        steps=[
            step(f"Условие: правая часть неотрицательна, $x {sgn(c)} \\ge 0$. Возводим в квадрат: $x {sgn(a)} = (x {sgn(c)})^{{2}}$.", f"Шарт: оң жағы теріс емес, $x {sgn(c)} \\ge 0$. Квадраттаймыз: $x {sgn(a)} = (x {sgn(c)})^{{2}}$."),
            step(f"${poly([1, 2*c - 1, c*c - a])} = 0$, корни ${root}$ и ${other}$.", f"${poly([1, 2*c - 1, c*c - a])} = 0$, түбірлері ${root}$ және ${other}$."),
            step(f"При $x = {other}$ правая часть ${other + c} < 0$ — посторонний корень. Ответ: ${root}$.", f"$x = {other}$ болғанда оң жағы ${other + c} < 0$ — бөгде түбір. Жауабы: ${root}$.", True),
        ],
        difficulty=3,
        verify=f"((1-2*({c}))+sqrt((2*({c})-1)^2-4*(({c})^2-({a}))))/2" if root > other else f"((1-2*({c}))-sqrt((2*({c})-1)^2-4*(({c})^2-({a}))))/2",
    )


# ---------- показательные и логарифмические ----------

def exp_simple(r):
    a = r.choice([2, 3, 5])
    c = r.randint(2, {2: 7, 3: 5, 5: 3}[a])
    b = nz(r, -4, 4)
    x0 = c - b
    return single(
        prompt=T(f"Решите уравнение ${a}^{{x {sgn(b)}}} = {a**c}$.", f"${a}^{{x {sgn(b)}}} = {a**c}$ теңдеуін шешіңіз."),
        correct=plain(x0),
        wrongs=[(plain(c + b), "sign"), (opt(Fr(a ** c, a) - b), "formula"), (plain(c), "calc")],
        steps=[
            step(f"Запишем правую часть как степень: ${a**c} = {a}^{{{c}}}$.", f"Оң жағын дәреже түрінде жазамыз: ${a**c} = {a}^{{{c}}}$."),
            step(f"Основания равны, значит равны показатели: $x {sgn(b)} = {c}$, $x = {x0}$.", f"Негіздері тең, демек көрсеткіштері тең: $x {sgn(b)} = {c}$, $x = {x0}$."),
            step("Ошибка: при переносе слагаемого из показателя не сменить знак.", "Қате: көрсеткіштегі қосылғышты көшіргенде таңбаны өзгертпеу.", True),
        ],
        difficulty=1,
        verify=f"log({a},{a**c})-({b})",
    )


def exp_diff_base(r):
    p = r.choice([2, 3])
    m, n = r.sample([1, 2, 3, 4], 2)
    b, d = r.randint(-3, 3), r.randint(-3, 3)
    # (p^m)^{x+b} = (p^n)^{x+d}  ->  m(x+b) = n(x+d)
    x0 = Fr(n * d - m * b, m - n)
    if x0.denominator != 1 or abs(x0) > 12:
        raise Skip()
    A, B = p ** m, p ** n
    left = f"{A}^{{x {sgn(b)}}}" if b else f"{A}^{{x}}"
    right = f"{B}^{{x {sgn(d)}}}" if d else f"{B}^{{x}}"
    wrong = Fr(d - b, 1)
    return single(
        prompt=T(f"Решите уравнение ${left} = {right}$.", f"${left} = {right}$ теңдеуін шешіңіз."),
        correct=plain(x0),
        wrongs=[(opt(wrong) if wrong != x0 else opt(x0 + 1), "formula"), (opt(-x0) if x0 != 0 else "1", "sign"), (opt(Fr(n * d + m * b, m + n)) , "calc")],
        steps=[
            step(f"Приведём к основанию ${p}$: ${A} = {p}^{{{m}}}$, ${B} = {p}^{{{n}}}$.", f"${p}$ негізіне келтіреміз: ${A} = {p}^{{{m}}}$, ${B} = {p}^{{{n}}}$."),
            step(f"${m}(x {sgn(b)}) = {n}(x {sgn(d)})$, откуда $x = {x0}$.", f"${m}(x {sgn(b)}) = {n}(x {sgn(d)})$, бұдан $x = {x0}$."),
            step("Ошибка: приравнять показатели при разных основаниях, не приведя их к одному.", "Қате: негіздерін бірдей етпей, әртүрлі негіздегі көрсеткіштерді теңестіру.", True),
        ],
        difficulty=2,
        verify=f"(({n})*({d})-({m})*({b}))/({m}-{n})",
    )


def log_simple(r):
    a = r.choice([2, 3, 5, 10])
    c = r.randint(0, {2: 6, 3: 4, 5: 3, 10: 3}[a])
    b = nz(r, -9, 9)
    x0 = a ** c - b
    L = "\\lg" if a == 10 else f"\\log_{{{a}}}"
    return single(
        prompt=T(f"Решите уравнение ${L}(x {sgn(b)}) = {c}$.", f"${L}(x {sgn(b)}) = {c}$ теңдеуін шешіңіз."),
        correct=plain(x0),
        wrongs=[(plain(a * c - b), "formula"), (plain(a ** c + b), "sign"), (plain(c ** a - b) if c ** a - b != x0 else plain(x0 + 1), "formula")],
        steps=[
            step(f"По определению логарифма: $x {sgn(b)} = {a}^{{{c}}} = {a**c}$.", f"Логарифм анықтамасы бойынша: $x {sgn(b)} = {a}^{{{c}}} = {a**c}$."),
            step(f"$x = {x0}$; проверка: $x {sgn(b)} = {a**c} > 0$.", f"$x = {x0}$; тексеру: $x {sgn(b)} = {a**c} > 0$."),
            step(f"Ошибка: умножить основание на значение логарифма (${a} \\cdot {c}$) вместо возведения в степень.", f"Қате: дәрежеге шығарудың орнына негізді логарифм мәніне көбейту (${a} \\cdot {c}$).", True),
        ],
        difficulty=1,
        verify=f"{a}^{c}-({b})",
    )


def log_sum_odz(r):
    a = r.choice([2, 3, 6])
    k = r.randint(1, 6)
    root = r.randint(k + 1, k + 8)
    m = root * (root - k)
    other = k - root
    L = f"\\log_{{{a}}}"
    return single(
        prompt=T(f"Решите уравнение ${L} x + {L}(x - {k}) = {L} {m}$.", f"${L} x + {L}(x - {k}) = {L} {m}$ теңдеуін шешіңіз."),
        correct=plain(root),
        wrongs=[(plain(other), "odz"), (f"{plain(other)}; {plain(root)}", "odz"), (plain(m + k) if m + k != root else plain(root + 1), "formula")],
        steps=[
            step(f"ОДЗ: $x > 0$ и $x - {k} > 0$, то есть $x > {k}$.", f"МЖМ: $x > 0$ және $x - {k} > 0$, яғни $x > {k}$."),
            step(f"Сумма логарифмов — логарифм произведения: $x(x - {k}) = {m}$, ${poly([1, -k, -m])} = 0$, корни ${root}$ и ${other}$.", f"Логарифмдер қосындысы — көбейтіндінің логарифмі: $x(x - {k}) = {m}$, ${poly([1, -k, -m])} = 0$, түбірлері ${root}$ және ${other}$."),
            step(f"${other}$ не входит в ОДЗ. Ответ: ${root}$.", f"${other}$ МЖМ-ге кірмейді. Жауабы: ${root}$.", True),
        ],
        difficulty=2,
        verify=f"({k}+sqrt({k}^2+4*{m}))/2",
    )


def exp_quadratic(r):
    u, v = r.sample([0, 1, 2, 3, 4], 2)
    P, Q = 2 ** u, 2 ** v
    s, p = P + Q, P * Q
    val = u + v
    return single(
        prompt=T(f"Найдите сумму корней уравнения $4^{{x}} - {s} \\cdot 2^{{x}} + {p} = 0$.", f"$4^{{x}} - {s} \\cdot 2^{{x}} + {p} = 0$ теңдеуінің түбірлерінің қосындысын табыңыз."),
        correct=plain(val),
        wrongs=[(plain(s), "formula"), (plain(p) if p != val else plain(val + 3), "formula"), (plain(max(u, v)) if max(u, v) != val else plain(val + 1), "condition")],
        steps=[
            step(f"Замена $t = 2^{{x}} > 0$: $t^{{2}} - {s}t + {p} = 0$, $t = {P}$ или $t = {Q}$.", f"Ауыстыру $t = 2^{{x}} > 0$: $t^{{2}} - {s}t + {p} = 0$, $t = {P}$ немесе $t = {Q}$."),
            step(f"$2^{{x}} = {P} \\Rightarrow x = {u}$; $2^{{x}} = {Q} \\Rightarrow x = {v}$. Сумма: ${val}$.", f"$2^{{x}} = {P} \\Rightarrow x = {u}$; $2^{{x}} = {Q} \\Rightarrow x = {v}$. Қосындысы: ${val}$."),
            step(f"Ошибка: дать сумму корней по $t$ (это ${s}$), а не по $x$.", f"Қате: $x$ бойынша емес, $t$ бойынша түбірлер қосындысын беру (ол ${s}$).", True),
        ],
        difficulty=2,
        verify=f"log(2,{P})+log(2,{Q})",
    )


def log_value(r):
    a, b = r.sample([2, 3, 5, 7], 2)
    k = r.randint(2, 5)
    val = k
    return single(
        prompt=T(f"Вычислите $\\log_{{{a}}} {b} \\cdot \\log_{{{b}}} {a**k}$.", f"$\\log_{{{a}}} {b} \\cdot \\log_{{{b}}} {a**k}$ есептеңіз."),
        correct=plain(val),
        wrongs=[(plain(a * k) if a * k != val else plain(val + 2), "formula"), (opt(Fr(1, k)), "formula"), (plain(k * b) if k * b != val else plain(val + 1), "calc")],
        steps=[
            step(f"${a**k} = {a}^{{{k}}}$, поэтому $\\log_{{{b}}} {a**k} = {k}\\log_{{{b}}} {a}$.", f"${a**k} = {a}^{{{k}}}$, сондықтан $\\log_{{{b}}} {a**k} = {k}\\log_{{{b}}} {a}$."),
            step(f"$\\log_{{{a}}} {b} \\cdot \\log_{{{b}}} {a} = 1$, ответ ${k}$.", f"$\\log_{{{a}}} {b} \\cdot \\log_{{{b}}} {a} = 1$, жауабы ${k}$."),
            step("Ошибка: не заметить, что логарифмы с переставленными основанием и аргументом дают в произведении 1.", "Қате: негізі мен аргументі ауысқан логарифмдердің көбейтіндісі 1 екенін байқамау.", True),
        ],
        difficulty=3,
        verify=f"log({a},{b})*log({b},{a**k})",
    )


# ================= 03 Системы уравнений =================

def sys_lin(r):
    x0, y0 = nz(r, -7, 7), nz(r, -7, 7)
    a, b, c, d = nz(r, -5, 5), nz(r, -5, 5), nz(r, -5, 5), nz(r, -5, 5)
    if a * d - b * c == 0:
        raise Skip()
    e, f = a * x0 + b * y0, c * x0 + d * y0
    ask = r.choice(["sum", "prod"])
    val = x0 + y0 if ask == "sum" else x0 * y0
    L1 = f"{poly([a, 0], 'x')} {'+' if b > 0 else '-'} {'' if abs(b) == 1 else abs(b)}y = {e}"
    L2 = f"{poly([c, 0], 'x')} {'+' if d > 0 else '-'} {'' if abs(d) == 1 else abs(d)}y = {f}"
    q = "$x + y$" if ask == "sum" else "$x \\cdot y$"
    wrongs = [(plain(x0 - y0) if ask == "sum" else plain(x0 + y0), "formula"), (plain(-val), "sign"), (plain(val + (1 if val >= 0 else -1) * r.randint(1, 3)), "calc")]
    return single(
        prompt=T(f"Решите систему $\\begin{{cases}} {L1} \\\\ {L2} \\end{{cases}}$ и найдите {q}.", f"$\\begin{{cases}} {L1} \\\\ {L2} \\end{{cases}}$ жүйесін шешіп, {q} табыңыз."),
        correct=plain(val),
        wrongs=wrongs,
        steps=[
            step("Решаем сложением или подстановкой: умножим уравнения так, чтобы коэффициенты при одной переменной стали противоположными.", "Қосу немесе ауыстыру тәсілімен шешеміз: бір айнымалының коэффициенттері қарама-қарсы болатындай теңдеулерді көбейтеміз."),
            step(f"Получаем $x = {x0}$, $y = {y0}$ (проверка: ${a} \\cdot ({x0}) {'+' if b > 0 else '-'} {abs(b)} \\cdot ({y0}) = {e}$).", f"$x = {x0}$, $y = {y0}$ шығады (тексеру: ${a} \\cdot ({x0}) {'+' if b > 0 else '-'} {abs(b)} \\cdot ({y0}) = {e}$)."),
            step(f"{q} $= {val}$. Ошибка: потерять знак при умножении уравнения на отрицательное число.", f"{q} $= {val}$. Қате: теңдеуді теріс санға көбейткенде таңбаны жоғалту.", True),
        ],
        difficulty=1,
        verify=(f"(({e})*({d})-({b})*({f}))/(({a})*({d})-({b})*({c}))+(({a})*({f})-({e})*({c}))/(({a})*({d})-({b})*({c}))" if ask == "sum"
                else f"(({e})*({d})-({b})*({f}))/(({a})*({d})-({b})*({c}))*(({a})*({f})-({e})*({c}))/(({a})*({d})-({b})*({c}))"),
    )


def sys_nonlin(r):
    x0, y0 = r.randint(-6, 9), r.randint(-6, 9)
    d = x0 - y0
    if d == 0 or x0 + y0 == 0:
        raise Skip()
    m = x0 * x0 - y0 * y0
    return single(
        prompt=T(f"Решите систему $\\begin{{cases}} x^{{2}} - y^{{2}} = {m} \\\\ x - y = {d} \\end{{cases}}$. В ответ запишите $y$.", f"$\\begin{{cases}} x^{{2}} - y^{{2}} = {m} \\\\ x - y = {d} \\end{{cases}}$ жүйесін шешіңіз. Жауапқа $y$-ті жазыңыз."),
        correct=plain(y0),
        wrongs=[(plain(x0), "condition"), (plain(Fr(m, d)), "condition"), (plain(-y0) if -y0 not in (x0, Fr(m, d)) else plain(y0 + 1), "sign")],
        steps=[
            step(f"$x^{{2}} - y^{{2}} = (x - y)(x + y)$, значит ${d}(x + y) = {m}$, $x + y = {x0 + y0}$.", f"$x^{{2}} - y^{{2}} = (x - y)(x + y)$, демек ${d}(x + y) = {m}$, $x + y = {x0 + y0}$."),
            step(f"Складываем с $x - y = {d}$: $2x = {2*x0}$, $x = {x0}$, тогда $y = {y0}$.", f"$x - y = {d}$-мен қосамыз: $2x = {2*x0}$, $x = {x0}$, онда $y = {y0}$."),
            step("Ошибка: в ответ записать $x$ или $x + y$, а спрашивали $y$.", "Қате: жауапқа $x$ немесе $x + y$ жазу, ал сұрағаны $y$.", True),
        ],
        difficulty=2,
        verify=f"(({m})/({d})-({d}))/2",
    )


def sys_word(r):
    p1, p2 = r.choice([(150, 90), (120, 200), (250, 80), (300, 140), (180, 60), (220, 130), (400, 150)])
    a, b = r.randint(2, 5), r.randint(1, 4)
    c, d = r.randint(1, 4), r.randint(2, 6)
    if a * d == b * c:
        raise Skip()
    s1, s2 = a * p1 + b * p2, c * p1 + d * p2
    return single(
        prompt=T(f"За {a} тетради и {b} ручки заплатили {s1} ₸, а за {c} тетради и {d} ручек — {s2} ₸. Сколько тенге стоит одна ручка?",
                 f"{a} дәптер мен {b} қаламға {s1} ₸, ал {c} дәптер мен {d} қаламға {s2} ₸ төленді. Бір қалам неше теңге тұрады?"),
        correct=str(p2),
        wrongs=[(str(p1), "condition"), (str(abs(p1 - p2)) if abs(p1 - p2) not in (p1, p2) else str(p2 + 10), "calc"), (str((s1 + s2) // (a + b + c + d)) if (s1 + s2) // (a + b + c + d) not in (p1, p2) else str(p2 + 20), "formula")],
        steps=[
            step(f"Пусть тетрадь стоит $x$ ₸, ручка — $y$ ₸: $\\begin{{cases}} {a}x + {b if b != 1 else ''}y = {s1} \\\\ {c if c != 1 else ''}x + {d}y = {s2} \\end{{cases}}$.", f"Дәптер $x$ ₸, қалам $y$ ₸ болсын: $\\begin{{cases}} {a}x + {b if b != 1 else ''}y = {s1} \\\\ {c if c != 1 else ''}x + {d}y = {s2} \\end{{cases}}$."),
            step(f"Решая систему, получаем $x = {p1}$, $y = {p2}$.", f"Жүйені шешіп, $x = {p1}$, $y = {p2}$ аламыз."),
            step("Ошибка: ответить ценой тетради — спрашивали ручку.", "Қате: дәптердің бағасын жауап ету — сұрағаны қалам.", True),
        ],
        difficulty=2,
        verify=f"({a}*{s2}-{c}*{s1})/({a}*{d}-{b}*{c})",
    )


def sys_match(r):
    sols = []
    for _ in range(2):
        x0, y0 = nz(r, -6, 8), nz(r, -6, 8)
        sols.append((x0, y0))
    if sols[0][0] == sols[1][0] or sols[0][0] + sols[0][1] == 0 or sols[1][0] + sols[1][1] == 0:
        raise Skip()
    pairs, vp, st = [], [], []
    for x0, y0 in sols:
        s, d = x0 + y0, x0 - y0
        left = f"$x + y = {s},\\ x - y = {d}$"
        pairs.append((left, plain(x0)))
        vp.append((left, f"(({s})+({d}))/2"))
        st.append(step(f"Сложим уравнения: $2x = {s + d}$, $x = {x0}$.", f"Теңдеулерді қосамыз: $2x = {s + d}$, $x = {x0}$."))
    d = [plain(sols[0][1]), plain(sols[1][0] + sols[1][1]), plain(-sols[0][0])]
    return matching(
        prompt=T("Установите соответствие: система → значение $x$.", "Сәйкестікті орнатыңыз: жүйе → $x$ мәні."),
        pairs=pairs,
        distractors=d,
        steps=st + [step("Ловушка: записать $y$ или $x + y$ вместо $x$.", "Тұзақ: $x$-тің орнына $y$ немесе $x + y$ жазу.", True)],
        difficulty=1,
        verify_pairs=vp,
    )


def sys_exp(r):
    x0, y0 = r.randint(-2, 6), r.randint(-2, 6)
    if x0 == y0 or x0 * y0 == 0:
        raise Skip()
    s, d = x0 + y0, x0 - y0
    if s < 1:
        raise Skip()
    a = r.choice([2, 3])
    if a ** s > 3000:
        raise Skip()
    D = f"{a**d}" if d >= 0 else f"\\frac{{1}}{{{a**(-d)}}}"
    val = x0 * y0
    return single(
        prompt=T(f"Решите систему $\\begin{{cases}} {a}^{{x}} \\cdot {a}^{{y}} = {a**s} \\\\ {a}^{{x - y}} = {D} \\end{{cases}}$ и найдите $xy$.", f"$\\begin{{cases}} {a}^{{x}} \\cdot {a}^{{y}} = {a**s} \\\\ {a}^{{x - y}} = {D} \\end{{cases}}$ жүйесін шешіп, $xy$ табыңыз."),
        correct=plain(val),
        wrongs=[(plain(x0 + y0) if x0 + y0 != val else plain(val + 1), "formula"), (plain(-val), "sign"), (plain(a ** s) if a ** s != val else plain(val + 2), "formula")],
        steps=[
            step(f"${a}^{{x}} \\cdot {a}^{{y}} = {a}^{{x + y}} = {a}^{{{s}}}$, значит $x + y = {s}$; из второго $x - y = {d}$.", f"${a}^{{x}} \\cdot {a}^{{y}} = {a}^{{x + y}} = {a}^{{{s}}}$, демек $x + y = {s}$; екіншісінен $x - y = {d}$."),
            step(f"$x = {x0}$, $y = {y0}$, $xy = {val}$.", f"$x = {x0}$, $y = {y0}$, $xy = {val}$."),
            step("Ошибка: при умножении степеней перемножить показатели.", "Қате: дәрежелерді көбейткенде көрсеткіштерді көбейту.", True),
        ],
        difficulty=2,
        verify=f"((log({a},{a**s})+({d}))/2)*((log({a},{a**s})-({d}))/2)",
    )


def sys_log(r):
    x0, y0 = r.choice([(8, 2), (16, 4), (32, 2), (16, 1), (64, 4), (8, 1), (32, 8), (64, 16), (4, 1), (128, 2), (64, 1), (16, 2)])
    s = int(math.log2(x0 * y0))
    d = x0 - y0
    return single(
        prompt=T(f"Решите систему $\\begin{{cases}} \\log_{{2}} x + \\log_{{2}} y = {s} \\\\ x - y = {d} \\end{{cases}}$. Найдите $x + y$.", f"$\\begin{{cases}} \\log_{{2}} x + \\log_{{2}} y = {s} \\\\ x - y = {d} \\end{{cases}}$ жүйесін шешіңіз. $x + y$ табыңыз."),
        correct=plain(x0 + y0),
        wrongs=[(plain(s), "formula"), (plain(2 * s) if 2 * s != x0 + y0 else plain(x0 + y0 + 2), "formula"), (plain(x0 * y0) if x0 * y0 != x0 + y0 else plain(x0 + y0 - 1), "condition")],
        steps=[
            step(f"$\\log_{{2}}(xy) = {s}$, значит $xy = 2^{{{s}}} = {x0*y0}$ ($x, y > 0$).", f"$\\log_{{2}}(xy) = {s}$, демек $xy = 2^{{{s}}} = {x0*y0}$ ($x, y > 0$)."),
            step(f"$x = y + {d}$: $y(y + {d}) = {x0*y0}$, положительный корень $y = {y0}$, $x = {x0}$. $x + y = {x0 + y0}$.", f"$x = y + {d}$: $y(y + {d}) = {x0*y0}$, оң түбірі $y = {y0}$, $x = {x0}$. $x + y = {x0 + y0}$."),
            step(f"Отрицательный корень $y = {-x0}$ не подходит: логарифм отрицательного числа не определён.", f"Теріс түбір $y = {-x0}$ жарамайды: теріс санның логарифмі анықталмаған.", True),
        ],
        difficulty=2,
        verify=f"sqrt(({d})^2+4*2^{s})",
    )


def sys_root(r):
    a, b = r.sample(range(1, 10), 2)
    if a < b:
        a, b = b, a
    s, d = a + b, a * a - b * b
    return single(
        prompt=T(f"Решите систему $\\begin{{cases}} \\sqrt{{x}} + \\sqrt{{y}} = {s} \\\\ x - y = {d} \\end{{cases}}$. Найдите $x$.", f"$\\begin{{cases}} \\sqrt{{x}} + \\sqrt{{y}} = {s} \\\\ x - y = {d} \\end{{cases}}$ жүйесін шешіңіз. $x$ табыңыз."),
        correct=plain(a * a),
        wrongs=[(plain(a), "condition"), (plain(b * b), "condition"), (plain(Fr(s + d, 2)) if Fr(s + d, 2) not in (a * a, a, b * b) else plain(a * a + 1), "formula")],
        steps=[
            step(f"$x - y = (\\sqrt{{x}} - \\sqrt{{y}})(\\sqrt{{x}} + \\sqrt{{y}})$, значит $\\sqrt{{x}} - \\sqrt{{y}} = \\frac{{{d}}}{{{s}}} = {a - b}$.", f"$x - y = (\\sqrt{{x}} - \\sqrt{{y}})(\\sqrt{{x}} + \\sqrt{{y}})$, демек $\\sqrt{{x}} - \\sqrt{{y}} = \\frac{{{d}}}{{{s}}} = {a - b}$."),
            step(f"Складываем: $2\\sqrt{{x}} = {2*a}$, $\\sqrt{{x}} = {a}$, $x = {a*a}$.", f"Қосамыз: $2\\sqrt{{x}} = {2*a}$, $\\sqrt{{x}} = {a}$, $x = {a*a}$."),
            step(f"Ошибка: дать в ответ $\\sqrt{{x}} = {a}$, забыв возвести в квадрат.", f"Қате: квадраттауды ұмытып, жауапқа $\\sqrt{{x}} = {a}$ беру.", True),
        ],
        difficulty=3,
        verify=f"(({s})+({d})/({s}))^2/4",
    )


def sys_exp_lin(r):
    p = r.choice([2, 3])
    k = r.randint(1, 3)  # p^x = (p^(k+1))^y -> x = (k+1) y
    y0 = nz(r, -4, 5)
    x0 = (k + 1) * y0
    s = x0 + y0
    return single(
        prompt=T(f"Решите систему $\\begin{{cases}} {p}^{{x}} = {p**(k+1)}^{{y}} \\\\ x + y = {s} \\end{{cases}}$. Найдите $x$.", f"$\\begin{{cases}} {p}^{{x}} = {p**(k+1)}^{{y}} \\\\ x + y = {s} \\end{{cases}}$ жүйесін шешіңіз. $x$ табыңыз."),
        correct=plain(x0),
        wrongs=[(plain(y0), "condition"), (opt(Fr(s, 2)), "formula"), (opt(Fr(s * p ** (k + 1), p ** (k + 1) + 1)) if Fr(s * p ** (k + 1), p ** (k + 1) + 1) != x0 else plain(x0 + 1), "formula")],
        steps=[
            step(f"${p**(k+1)} = {p}^{{{k+1}}}$, значит ${p}^{{x}} = {p}^{{{k+1}y}}$ и $x = {k+1}y$.", f"${p**(k+1)} = {p}^{{{k+1}}}$, демек ${p}^{{x}} = {p}^{{{k+1}y}}$ және $x = {k+1}y$."),
            step(f"${k+1}y + y = {s}$, $y = {y0}$, $x = {x0}$.", f"${k+1}y + y = {s}$, $y = {y0}$, $x = {x0}$."),
            step(f"Ошибка: приравнять показатели $x = y$, не приведя ${p**(k+1)}$ к основанию ${p}$.", f"Қате: ${p**(k+1)}$-ті ${p}$ негізіне келтірмей, $x = y$ деп алу.", True),
        ],
        difficulty=2,
        verify=f"({k}+1)*({s})/({k}+2)",
    )


# ================= 04 Неравенства =================

def ineq_linear(r):
    a = nz(r, -6, 6)
    b, c = r.randint(-12, 12), r.randint(-12, 12)
    rel = r.choice([">", "<", "\\ge", "\\le"])
    bound = Fr(c - b, a)
    flip = a < 0
    eff = {">": "<", "<": ">", "\\ge": "\\le", "\\le": "\\ge"}[rel] if flip else rel
    closed = rel in ("\\ge", "\\le")
    def ans(rel_):
        if rel_ in (">", "\\ge"):
            return f"${iv(bound, None, '[' if closed else '(')}$"
        return f"${iv(None, bound, '(', ']' if closed else ')')}$"
    other = {">": "<", "<": ">", "\\ge": "\\le", "\\le": "\\ge"}[eff]
    wrong_closed = (f"${iv(bound, None, '(' if closed else '[')}$" if eff in (">", "\\ge") else f"${iv(None, bound, '(', ')' if closed else ']')}$")
    neg = -bound
    wrong_neg = (f"${iv(neg, None, '[' if closed else '(')}$" if eff in (">", "\\ge") else f"${iv(None, neg, '(', ']' if closed else ')')}$")
    if bound == 0:
        raise Skip()
    A = "" if a == 1 else ("-" if a == -1 else str(a))
    check_set({">": sp.Gt, "<": sp.Lt, "\\ge": sp.Ge, "\\le": sp.Le}[rel](a * X + b, c), ans(eff))
    return single(
        prompt=T(f"Решите неравенство ${A}x {sgn(b)} {rel} {c}$.", f"${A}x {sgn(b)} {rel} {c}$ теңсіздігін шешіңіз."),
        correct=ans(eff),
        wrongs=[(ans(other), "sign"), (wrong_closed, "condition"), (wrong_neg, "sign")],
        steps=[
            step(f"${A}x {rel} {c} {sgn(-b)}$, то есть ${A}x {rel} {c - b}$.", f"${A}x {rel} {c} {sgn(-b)}$, яғни ${A}x {rel} {c - b}$."),
            step(f"Делим на ${a}$" + (": число отрицательное, знак неравенства меняется" if flip else "") + f". Получаем $x {eff} {tex(bound)}$.", f"${a}$-ге бөлеміз" + (": сан теріс, теңсіздік таңбасы өзгереді" if flip else "") + f". $x {eff} {tex(bound)}$ шығады."),
            step("Ошибка: при делении на отрицательное число не перевернуть знак." if flip else "Ошибка: перепутать строгое и нестрогое неравенство (круглая или квадратная скобка).",
                 "Қате: теріс санға бөлгенде таңбаны өзгертпеу." if flip else "Қате: қатаң және қатаң емес теңсіздікті шатастыру (дөңгелек немесе тік жақша).", True),
        ],
        difficulty=1,
    )


def ineq_quad(r):
    r1, r2 = sorted(r.sample(range(-8, 9), 2))
    rel = r.choice(["<", "\\le", ">", "\\ge"])
    p, q = -(r1 + r2), r1 * r2
    closed = rel in ("\\le", "\\ge")
    L, R = ("[", "]") if closed else ("(", ")")
    inside = f"${iv(r1, r2, L, R)}$"
    outside = ivo(iv(None, r1, "(", R), iv(r2, None, L, ")"))
    corr, wrong = (inside, outside) if rel in ("<", "\\le") else (outside, inside)
    L2, R2 = ("(", ")") if closed else ("[", "]")
    wrong_c = f"${iv(r1, r2, L2, R2)}$" if rel in ("<", "\\le") else ivo(iv(None, r1, "(", R2), iv(r2, None, L2, ")"))
    wrong_s = f"${iv(-r2, -r1, L, R)}$" if rel in ("<", "\\le") else ivo(iv(None, -r2, "(", R), iv(-r1, None, L, ")"))
    if r1 == -r2:
        raise Skip()
    check_set({">": sp.Gt, "<": sp.Lt, "\\ge": sp.Ge, "\\le": sp.Le}[rel](X**2 + p * X + q, 0), corr)
    return single(
        prompt=T(f"Решите неравенство ${poly([1, p, q])} {rel} 0$.", f"${poly([1, p, q])} {rel} 0$ теңсіздігін шешіңіз."),
        correct=corr,
        wrongs=[(wrong, "sign"), (wrong_c, "condition"), (wrong_s, "sign")],
        steps=[
            step(f"Корни трёхчлена: ${r1}$ и ${r2}$; ветви параболы направлены вверх.", f"Үшмүшенің түбірлері: ${r1}$ және ${r2}$; парабола тармақтары жоғары бағытталған."),
            step(("Парабола ниже оси между корнями: " if rel in ("<", "\\le") else "Парабола выше оси вне корней: ") + corr.strip("$").join("$$") + ".",
                 ("Парабола түбірлер арасында осьтен төмен: " if rel in ("<", "\\le") else "Парабола түбірлерден тыс осьтен жоғары: ") + corr.strip("$").join("$$") + "."),
            step("Ошибка: перепутать «между корнями» и «вне корней» или знаки корней (по Виету корни — не $-p$).", "Қате: «түбірлер арасында» мен «түбірлерден тыс»-ты немесе түбірлер таңбасын шатастыру.", True),
        ],
        difficulty=2,
    )


def ineq_quad_count(r):
    r1, r2 = sorted(r.sample(range(-8, 9), 2))
    if r2 - r1 < 2:
        raise Skip()
    strict = r.random() < 0.5
    p, q = -(r1 + r2), r1 * r2
    cnt = r2 - r1 - 1 if strict else r2 - r1 + 1
    other = r2 - r1 + 1 if strict else r2 - r1 - 1
    return single(
        prompt=T(f"Сколько целых решений имеет неравенство ${poly([1, p, q])} {'<' if strict else '\\le'} 0$?", f"${poly([1, p, q])} {'<' if strict else '\\le'} 0$ теңсіздігінің неше бүтін шешімі бар?"),
        correct=plain(cnt),
        wrongs=[(plain(other), "condition"), (plain(r2 - r1), "calc"), (T("бесконечно много", "шексіз көп"), "sign")],
        steps=[
            step(f"Корни ${r1}$ и ${r2}$, решение: ${iv(r1, r2, '(' if strict else '[', ')' if strict else ']')}$.", f"Түбірлері ${r1}$ және ${r2}$, шешімі: ${iv(r1, r2, '(' if strict else '[', ')' if strict else ']')}$."),
            step(f"Целые числа от ${r1 + (1 if strict else 0)}$ до ${r2 - (1 if strict else 0)}$: их ${cnt}$.", f"${r1 + (1 if strict else 0)}$-ден ${r2 - (1 if strict else 0)}$-ге дейінгі бүтін сандар: ${cnt}$."),
            step("Ошибка: " + ("включить концы при строгом неравенстве." if strict else "потерять концы — при «≤» корни входят в ответ."), "Қате: " + ("қатаң теңсіздікте ұштарын қосу." if strict else "ұштарын жоғалту — «≤» болғанда түбірлер жауапқа кіреді."), True),
        ],
        difficulty=2,
        verify=f"{r2}-({r1})" + ("-1" if strict else "+1"),
    )


def ineq_exp(r):
    big = r.random() < 0.5
    a = r.choice([2, 3, 5]) if big else r.choice([2, 3])
    m, n = r.randint(-4, 4), r.randint(-2, 3)
    rel = r.choice([">", "\\le"])
    bound = m + n
    base = str(a) if big else f"\\left(\\frac{{1}}{{{a}}}\\right)"
    eff = rel if big else {">": "<", "\\le": "\\ge"}[rel]
    closed = eff in ("\\le", "\\ge")
    def ans(e, bnd):
        if e in (">", "\\ge"):
            return f"${iv(bnd, None, '[' if e == '\\ge' else '(')}$"
        return f"${iv(None, bnd, '(', ']' if e == '\\le' else ')')}$"
    flip = {">": "<", "<": ">", "\\le": "\\ge", "\\ge": "\\le"}[eff]
    rhs = tex(Fr(a) ** n) if big else tex(Fr(1, a) ** n)
    check_set({">": sp.Gt, "<": sp.Lt, "\\ge": sp.Ge, "\\le": sp.Le}[rel]((sp.Integer(a) if big else sp.Rational(1, a)) ** (X - m), (sp.Integer(a) if big else sp.Rational(1, a)) ** n), ans(eff, bound))
    return single(
        prompt=T(f"Решите неравенство ${base}^{{x {sgn(-m)}}} {rel} {rhs}$.", f"${base}^{{x {sgn(-m)}}} {rel} {rhs}$ теңсіздігін шешіңіз."),
        correct=ans(eff, bound),
        wrongs=[(ans(flip, bound), "sign"), (ans(eff, n - m) if n - m != bound else ans(eff, bound + 1), "sign"), (ans(eff, n), "calc")],
        steps=[
            step(f"Правая часть — степень того же основания: ${rhs} = {base}^{{{n}}}$.", f"Оң жағы — сол негіздің дәрежесі: ${rhs} = {base}^{{{n}}}$."),
            step(("Основание больше 1 — функция возрастает, знак сохраняется" if big else "Основание меньше 1 — функция убывает, знак меняется") + f": $x {sgn(-m)} {eff} {n}$, $x {eff} {bound}$.",
                 ("Негізі 1-ден үлкен — функция өседі, таңба сақталады" if big else "Негізі 1-ден кіші — функция кемиді, таңба өзгереді") + f": $x {sgn(-m)} {eff} {n}$, $x {eff} {bound}$."),
            step("Ошибка: не сменить знак при основании меньше 1." if not big else "Ошибка: при переносе $-m$ в правую часть не сменить знак.", "Қате: негізі 1-ден кіші болғанда таңбаны өзгертпеу." if not big else "Қате: $-m$-ді оңға шығарғанда таңбасын өзгертпеу.", True),
        ],
        difficulty=2,
    )


def ineq_log(r):
    a = r.randint(-5, 6)
    b = r.randint(1, 4)
    up = a + 2 ** b
    check_set(sp.Ge(sp.log(X - a) / sp.log(sp.Rational(1, 2)), -b), f"${iv(a, up, '(', ']')}$", sp.Interval.open(a, sp.oo))
    return single(
        prompt=T(f"Решите неравенство $\\log_{{\\frac{{1}}{{2}}}}(x {sgn(-a)}) \\ge {-b}$.", f"$\\log_{{\\frac{{1}}{{2}}}}(x {sgn(-a)}) \\ge {-b}$ теңсіздігін шешіңіз."),
        correct=f"${iv(a, up, '(', ']')}$",
        wrongs=[(f"${iv(None, up, '(', ']')}$", "odz"), (f"${iv(up, None, '[', ')')}$", "sign"), (f"${iv(a, a - 2 ** b if a - 2**b > a else a + b, '(', ']')}$", "formula")],
        steps=[
            step(f"ОДЗ: $x {sgn(-a)} > 0$, $x > {a}$.", f"МЖМ: $x {sgn(-a)} > 0$, $x > {a}$."),
            step(f"$-{b} = \\log_{{\\frac{{1}}{{2}}}} 2^{{{b}}}$. Основание меньше 1, знак меняется: $x {sgn(-a)} \\le {2**b}$, $x \\le {up}$.", f"$-{b} = \\log_{{\\frac{{1}}{{2}}}} 2^{{{b}}}$. Негізі 1-ден кіші, таңба өзгереді: $x {sgn(-a)} \\le {2**b}$, $x \\le {up}$."),
            step(f"С учётом ОДЗ: ${iv(a, up, '(', ']')}$. Ошибка: забыть ОДЗ и записать $x \\le {up}$.", f"МЖМ-ді ескерсек: ${iv(a, up, '(', ']')}$. Қате: МЖМ-ді ұмытып, $x \\le {up}$ деп жазу.", True),
        ],
        difficulty=3,
    )


# ================= 05 Системы неравенств =================

def sysineq_linear(r):
    a = r.randint(-6, 4)
    b = r.randint(a + 1, a + 8)
    k1, k2 = r.randint(2, 5), r.randint(2, 5)
    c1, c2 = r.randint(-9, 9), r.randint(-9, 9)
    # k1 x + c1 > k1 a + c1  -> x > a ; k2 x + c2 <= k2 b + c2 -> x <= b
    e1, e2 = k1 * a + c1, k2 * b + c2
    got = sp.solveset(sp.Gt(k1 * X + c1, e1), X, sp.S.Reals).intersect(sp.solveset(sp.Le(k2 * X + c2, e2), X, sp.S.Reals))
    assert same_set(got, parse_iv(f"${iv(a, b, '(', ']')}$")), got
    return single(
        prompt=T(f"Решите систему неравенств $\\begin{{cases}} {k1}x {sgn(c1)} > {e1} \\\\ {k2}x {sgn(c2)} \\le {e2} \\end{{cases}}$.", f"$\\begin{{cases}} {k1}x {sgn(c1)} > {e1} \\\\ {k2}x {sgn(c2)} \\le {e2} \\end{{cases}}$ теңсіздіктер жүйесін шешіңіз."),
        correct=f"${iv(a, b, '(', ']')}$",
        wrongs=[(f"${iv(a, b, '[', ')')}$", "condition"), (ivo(iv(None, a, '(', ']'), iv(b, None, '(', ')')), "sign"), (f"${iv(a, None, '(', ')')}$", "condition")],
        steps=[
            step(f"Первое: ${k1}x > {e1 - c1}$, $x > {a}$. Второе: ${k2}x \\le {e2 - c2}$, $x \\le {b}$.", f"Біріншісі: ${k1}x > {e1 - c1}$, $x > {a}$. Екіншісі: ${k2}x \\le {e2 - c2}$, $x \\le {b}$."),
            step(f"Пересечение: ${iv(a, b, '(', ']')}$.", f"Қиылысуы: ${iv(a, b, '(', ']')}$."),
            step("Ошибка: взять объединение вместо пересечения или перепутать скобки у строгого и нестрогого знаков.", "Қате: қиылысудың орнына бірігуді алу немесе қатаң және қатаң емес таңбалардың жақшаларын шатастыру.", True),
        ],
        difficulty=1,
    )


def sysineq_int_sum(r):
    a, b = Fr(r.randint(-15, 5), r.choice([2, 3])), Fr(r.randint(0, 20), r.choice([2, 3]))
    if b - a < 2 or a.denominator == 1 or b.denominator == 1:
        raise Skip()
    lo, hi = math.floor(a) + 1, math.floor(b)
    ints = list(range(lo, hi + 1))
    val = sum(ints)
    k = r.randint(2, 4)
    return single(
        prompt=T(f"Найдите сумму целых решений системы $\\begin{{cases}} {k}x > {tex(k * a)} \\\\ x \\le {tex(b)} \\end{{cases}}$.", f"$\\begin{{cases}} {k}x > {tex(k * a)} \\\\ x \\le {tex(b)} \\end{{cases}}$ жүйесінің бүтін шешімдерінің қосындысын табыңыз."),
        correct=plain(val),
        wrongs=[(plain(len(ints)) if len(ints) != val else plain(val + 1), "condition"), (plain(val + (math.floor(a))) if math.floor(a) != 0 else plain(val - 1), "condition"), (plain(val - hi) if hi != 0 else plain(val + 2), "calc")],
        steps=[
            step(f"$x > {tex(a)}$ и $x \\le {tex(b)}$: целые числа от ${lo}$ до ${hi}$.", f"$x > {tex(a)}$ және $x \\le {tex(b)}$: ${lo}$-ден ${hi}$-ге дейінгі бүтін сандар."),
            step(f"Их сумма: ${val}$.", f"Олардың қосындысы: ${val}$."),
            step("Ошибка: дать количество решений вместо суммы или захватить лишнее целое у строгой границы.", "Қате: қосындының орнына шешімдер санын беру немесе қатаң шекарадағы артық бүтін санды алу.", True),
        ],
        difficulty=2,
        verify="+".join(f"({v})" for v in ints) if ints else "0",
    )


def sysineq_quad(r):
    k = r.randint(2, 8)
    a = r.randint(-k + 1, k - 2)
    ask = r.choice(["max", "min"])
    lo, hi = a + 1, k
    val = hi if ask == "max" else lo
    q = "наибольшее" if ask == "max" else "наименьшее"
    qk = "ең үлкен" if ask == "max" else "ең кіші"
    return single(
        prompt=T(f"Найдите {q} целое решение системы $\\begin{{cases}} x^{{2}} \\le {k*k} \\\\ x > {a} \\end{{cases}}$.", f"$\\begin{{cases}} x^{{2}} \\le {k*k} \\\\ x > {a} \\end{{cases}}$ жүйесінің {qk} бүтін шешімін табыңыз."),
        correct=plain(val),
        wrongs=[(plain(-k) if -k != val else plain(val + 3), "condition"), (plain(a) if a != val else plain(val - 2), "condition"), (plain(k * k) if k * k != val else plain(val + 1), "formula")],
        steps=[
            step(f"$x^{{2}} \\le {k*k} \\iff -{k} \\le x \\le {k}$.", f"$x^{{2}} \\le {k*k} \\iff -{k} \\le x \\le {k}$."),
            step(f"С учётом $x > {a}$: ${iv(a, k, '(', ']')}$, {q} целое — ${val}$.", f"$x > {a}$ ескерілсе: ${iv(a, k, '(', ']')}$, {qk} бүтін — ${val}$."),
            step(f"Ошибка: решить $x^{{2}} \\le {k*k}$ как $x \\le {k}$ и потерять левую границу или взять ${k*k}$ вместо ${k}$.", f"Қате: $x^{{2}} \\le {k*k}$-ті $x \\le {k}$ деп шешіп, сол шекараны жоғалту немесе ${k}$-ның орнына ${k*k}$ алу.", True),
        ],
        difficulty=2,
        verify=(f"sqrt({k*k})" if ask == "max" else f"{a}+1"),
    )


def sysineq_exp_log(r):
    a = r.choice([2, 3])
    m = r.randint(1, 3)
    b = r.choice([2, 3])
    n = r.randint(2, 3)
    lo, hi = m, b ** n
    if hi - lo < 2:
        raise Skip()
    cnt = hi - lo - 1
    return single(
        prompt=T(f"Сколько целых решений имеет система $\\begin{{cases}} {a}^{{x}} > {a**m} \\\\ \\log_{{{b}}} x < {n} \\end{{cases}}$?", f"$\\begin{{cases}} {a}^{{x}} > {a**m} \\\\ \\log_{{{b}}} x < {n} \\end{{cases}}$ жүйесінің неше бүтін шешімі бар?"),
        correct=plain(cnt),
        wrongs=[(plain(cnt + 1), "condition"), (plain(cnt + 2), "condition"), (plain(b * n - lo - 1) if b * n - lo - 1 not in (cnt, cnt + 1, cnt + 2) and b * n - lo - 1 > 0 else plain(cnt + 3), "formula")],
        steps=[
            step(f"${a}^{{x}} > {a}^{{{m}}} \\Rightarrow x > {m}$; $\\log_{{{b}}} x < {n} \\Rightarrow 0 < x < {b}^{{{n}}} = {hi}$.", f"${a}^{{x}} > {a}^{{{m}}} \\Rightarrow x > {m}$; $\\log_{{{b}}} x < {n} \\Rightarrow 0 < x < {b}^{{{n}}} = {hi}$."),
            step(f"Пересечение ${iv(lo, hi)}$: целые ${lo + 1}, \\dots, {hi - 1}$ — всего ${cnt}$.", f"Қиылысуы ${iv(lo, hi)}$: бүтіндері ${lo + 1}, \\dots, {hi - 1}$ — барлығы ${cnt}$."),
            step(f"Ошибка: посчитать $\\log_{{{b}}} x < {n}$ как $x < {b*n}$ (умножить вместо степени) или включить концы.", f"Қате: $\\log_{{{b}}} x < {n}$-ді $x < {b*n}$ деп есептеу (дәреженің орнына көбейту) немесе ұштарын қосу.", True),
        ],
        difficulty=3,
        verify=f"{b}^{n}-{m}-1",
    )


# ================= 06 Последовательности =================

def ap_term(r):
    a1, d, n = r.randint(-10, 15), nz(r, -6, 7), r.randint(5, 30)
    val = a1 + (n - 1) * d
    return single(
        prompt=T(f"В арифметической прогрессии $a_1 = {a1}$, $d = {d}$. Найдите $a_{{{n}}}$.", f"Арифметикалық прогрессияда $a_1 = {a1}$, $d = {d}$. $a_{{{n}}}$ табыңыз."),
        correct=plain(val),
        wrongs=[(plain(a1 + n * d), "formula"), (plain(a1 * n + d) if a1 * n + d != val else plain(val + 1), "formula"), (plain(a1 - (n - 1) * d) if d else plain(val + 2), "sign")],
        steps=[
            step("$a_n = a_1 + (n - 1)d$.", "$a_n = a_1 + (n - 1)d$."),
            step(f"$a_{{{n}}} = {a1} + {n - 1} \\cdot ({d}) = {val}$.", f"$a_{{{n}}} = {a1} + {n - 1} \\cdot ({d}) = {val}$."),
            step("Ошибка: умножить разность на $n$, а не на $n - 1$.", "Қате: айырманы $n - 1$-ге емес, $n$-ге көбейту.", True),
        ],
        difficulty=1,
        verify=f"{a1}+({n}-1)*({d})",
    )


def ap_sum(r):
    a1, d, n = r.randint(-8, 12), nz(r, -4, 6), r.randint(6, 25)
    an = a1 + (n - 1) * d
    val = (a1 + an) * n // 2 if (a1 + an) * n % 2 == 0 else None
    if val is None:
        raise Skip()
    return single(
        prompt=T(f"Найдите сумму первых ${n}$ членов арифметической прогрессии, если $a_1 = {a1}$, $d = {d}$.", f"$a_1 = {a1}$, $d = {d}$ болса, арифметикалық прогрессияның алғашқы ${n}$ мүшесінің қосындысын табыңыз."),
        correct=plain(val),
        wrongs=[(plain((a1 + an) * n), "formula"), (plain((a1 + a1 + n * d) * n // 2) if (a1 + a1 + n * d) * n % 2 == 0 else plain(val + n), "formula"), (plain(an), "condition")],
        steps=[
            step(f"$a_{{{n}}} = {a1} + {n - 1} \\cdot ({d}) = {an}$.", f"$a_{{{n}}} = {a1} + {n - 1} \\cdot ({d}) = {an}$."),
            step(f"$S_{{{n}}} = \\frac{{a_1 + a_{{{n}}}}}{{2}} \\cdot {n} = \\frac{{{a1 + an}}}{{2}} \\cdot {n} = {val}$.", f"$S_{{{n}}} = \\frac{{a_1 + a_{{{n}}}}}{{2}} \\cdot {n} = \\frac{{{a1 + an}}}{{2}} \\cdot {n} = {val}$."),
            step("Ошибка: забыть разделить на 2.", "Қате: 2-ге бөлуді ұмыту.", True),
        ],
        difficulty=1,
        verify=f"(2*({a1})+({n}-1)*({d}))*{n}/2",
    )


def gp_term(r):
    b1, q, n = nz(r, -5, 6), r.choice([2, 3, -2, -3, Fr(1, 2)]), r.randint(3, 7)
    val = b1 * F(q) ** (n - 1)
    if abs(val) > 5000:
        raise Skip()
    return single(
        prompt=T(f"В геометрической прогрессии $b_1 = {b1}$, $q = {tex(q)}$. Найдите $b_{{{n}}}$.", f"Геометриялық прогрессияда $b_1 = {b1}$, $q = {tex(q)}$. $b_{{{n}}}$ табыңыз."),
        correct=opt(val),
        wrongs=[(opt(b1 * F(q) ** n), "formula"), (opt(b1 + (n - 1) * F(q)), "formula"), (opt(-val), "sign")],
        steps=[
            step("$b_n = b_1 \\cdot q^{n - 1}$.", "$b_n = b_1 \\cdot q^{n - 1}$."),
            step(f"$b_{{{n}}} = {b1} \\cdot ({tex(q)})^{{{n - 1}}} = {tex(val)}$.", f"$b_{{{n}}} = {b1} \\cdot ({tex(q)})^{{{n - 1}}} = {tex(val)}$."),
            step("Ошибка: возвести $q$ в степень $n$ или перепутать с арифметической прогрессией.", "Қате: $q$-ды $n$ дәрежеге шығару немесе арифметикалық прогрессиямен шатастыру.", True),
        ],
        difficulty=1,
        verify=f"({b1})*({ex(q)})^({n}-1)",
    )


def ap_find(r):
    a1, d = r.randint(-10, 12), nz(r, -5, 6)
    k, m = sorted(r.sample(range(2, 15), 2))
    ak, am = a1 + (k - 1) * d, a1 + (m - 1) * d
    ask = r.choice(["d", "a1"])
    val = d if ask == "d" else a1
    return single(
        prompt=T(f"В арифметической прогрессии $a_{{{k}}} = {ak}$, $a_{{{m}}} = {am}$. Найдите {'разность $d$' if ask == 'd' else '$a_1$'}.", f"Арифметикалық прогрессияда $a_{{{k}}} = {ak}$, $a_{{{m}}} = {am}$. {'$d$ айырмасын' if ask == 'd' else '$a_1$-ді'} табыңыз."),
        correct=plain(val),
        wrongs=[(opt(Fr(am - ak, m - k + 1)) if ask == "d" else plain(ak - k * d), "formula"), (plain(-val), "sign"), (opt(Fr(am - ak, m)) if ask == "d" else plain(ak - (k - 2) * d), "calc")],
        steps=[
            step(f"$a_{{{m}}} - a_{{{k}}} = ({m} - {k})d$: ${am - ak} = {m - k}d$, $d = {d}$.", f"$a_{{{m}}} - a_{{{k}}} = ({m} - {k})d$: ${am - ak} = {m - k}d$, $d = {d}$."),
            step(f"$a_1 = a_{{{k}}} - {k - 1}d = {ak} - {k - 1} \\cdot ({d}) = {a1}$.", f"$a_1 = a_{{{k}}} - {k - 1}d = {ak} - {k - 1} \\cdot ({d}) = {a1}$."),
            step("Ошибка: между $a_k$ и $a_m$ не $m - k + 1$, а $m - k$ шагов.", "Қате: $a_k$ мен $a_m$ арасында $m - k + 1$ емес, $m - k$ қадам.", True),
        ],
        difficulty=2,
        verify=(f"(({am})-({ak}))/({m}-{k})" if ask == "d" else f"({ak})-({k}-1)*(({am})-({ak}))/({m}-{k})"),
    )


def gp_sum(r):
    b1, q, n = nz(r, -4, 5), r.choice([2, 3, -2]), r.randint(3, 6)
    val = Fr(b1 * (q ** n - 1), q - 1)
    if abs(val) > 3000:
        raise Skip()
    return single(
        prompt=T(f"Найдите сумму первых ${n}$ членов геометрической прогрессии с $b_1 = {b1}$, $q = {q}$.", f"$b_1 = {b1}$, $q = {q}$ болатын геометриялық прогрессияның алғашқы ${n}$ мүшесінің қосындысын табыңыз."),
        correct=opt(val),
        wrongs=[(opt(b1 * q ** (n - 1)), "condition"), (opt(Fr(b1 * (q ** (n - 1) - 1), q - 1)), "formula"), (opt(b1 * n * q) if b1 * n * q != val else opt(val + 1), "formula")],
        steps=[
            step("$S_n = \\frac{b_1(q^{n} - 1)}{q - 1}$.", "$S_n = \\frac{b_1(q^{n} - 1)}{q - 1}$."),
            step(f"$S_{{{n}}} = \\frac{{{b1}(({q})^{{{n}}} - 1)}}{{{q} - 1}} = {tex(val)}$.", f"$S_{{{n}}} = \\frac{{{b1}(({q})^{{{n}}} - 1)}}{{{q} - 1}} = {tex(val)}$."),
            step("Ошибка: дать последний член вместо суммы или взять степень $n - 1$ в формуле суммы.", "Қате: қосындының орнына соңғы мүшені беру немесе қосынды формуласында $n - 1$ дәрежесін алу.", True),
        ],
        difficulty=2,
        verify=f"({b1})*(({q})^{n}-1)/(({q})-1)",
    )


def gp_infinite(r):
    b1 = nz(r, -12, 24)
    q = r.choice([Fr(1, 2), Fr(1, 3), Fr(-1, 2), Fr(2, 3), Fr(1, 4), Fr(-1, 3), Fr(3, 4)])
    val = b1 / (1 - q)
    return single(
        prompt=T(f"Найдите сумму бесконечно убывающей геометрической прогрессии с $b_1 = {b1}$ и $q = {tex(q)}$.", f"$b_1 = {b1}$ және $q = {tex(q)}$ болатын шексіз кемімелі геометриялық прогрессияның қосындысын табыңыз."),
        correct=opt(val),
        wrongs=[(opt(b1 / (1 + q)), "sign"), (opt(b1 * (1 - q)), "formula"), (opt(b1 / q) if b1 / q != val else opt(val + 1), "formula")],
        steps=[
            step("$S = \\frac{b_1}{1 - q}$ при $|q| < 1$.", "$|q| < 1$ болғанда $S = \\frac{b_1}{1 - q}$."),
            step(f"$S = \\frac{{{b1}}}{{1 - ({tex(q)})}} = {tex(val)}$.", f"$S = \\frac{{{b1}}}{{1 - ({tex(q)})}} = {tex(val)}$."),
            step("Ошибка: при отрицательном $q$ потерять знак в знаменателе $1 - q$." if q < 0 else "Ошибка: написать $1 + q$ в знаменателе.", "Қате: $q$ теріс болғанда $1 - q$ бөлімінде таңбаны жоғалту." if q < 0 else "Қате: бөлімге $1 + q$ жазу.", True),
        ],
        difficulty=2,
        verify=f"({b1})/(1-({ex(q)}))",
    )


def prog_match(r):
    a1, d = r.randint(-5, 8), nz(r, -4, 5)
    b1, q = nz(r, -3, 4), r.choice([2, 3, -2])
    n = r.randint(4, 6)
    A = a1 + (n - 1) * d
    B = b1 * q ** (n - 1)
    if A == B:
        raise Skip()
    l1 = f"арифм. прогрессия: $a_1 = {a1}$, $d = {d}$, найти $a_{{{n}}}$"
    l2 = f"геом. прогрессия: $b_1 = {b1}$, $q = {q}$, найти $b_{{{n}}}$"
    k1 = f"арифм. прогрессия: $a_1 = {a1}$, $d = {d}$, $a_{{{n}}}$ табу"
    k2 = f"геом. прогрессия: $b_1 = {b1}$, $q = {q}$, $b_{{{n}}}$ табу"
    return matching(
        prompt=T("Установите соответствие: условие → ответ.", "Сәйкестікті орнатыңыз: шарт → жауап."),
        pairs=[(T(l1, k1), plain(A)), (T(l2, k2), plain(B))],
        distractors=[plain(a1 + n * d), plain(b1 * q ** n), plain(b1 + (n - 1) * q)],
        steps=[
            step(f"$a_{{{n}}} = {a1} + {n - 1} \\cdot ({d}) = {A}$.", f"$a_{{{n}}} = {a1} + {n - 1} \\cdot ({d}) = {A}$."),
            step(f"$b_{{{n}}} = {b1} \\cdot ({q})^{{{n - 1}}} = {B}$.", f"$b_{{{n}}} = {b1} \\cdot ({q})^{{{n - 1}}} = {B}$."),
            step("Ловушки: показатель $n$ вместо $n - 1$ и формула арифметической прогрессии для геометрической.", "Тұзақтар: $n - 1$-дің орнына $n$ көрсеткіші және геометриялық прогрессияға арифметикалық формула.", True),
        ],
        difficulty=1,
        verify_pairs=[(l1, f"{a1}+({n}-1)*({d})"), (l2, f"({b1})*({q})^({n}-1)")],
    )


def ap_n_from_sum(r):
    a1, d = r.randint(1, 9), r.randint(1, 5)
    n = r.randint(5, 20)
    S = n * (2 * a1 + (n - 1) * d) // 2
    if n * (2 * a1 + (n - 1) * d) % 2:
        raise Skip()
    return single(
        prompt=T(f"Сколько первых членов арифметической прогрессии $a_1 = {a1}$, $d = {d}$ нужно сложить, чтобы получить ${S}$?", f"Қосынды ${S}$ болуы үшін $a_1 = {a1}$, $d = {d}$ арифметикалық прогрессиясының алғашқы неше мүшесін қосу керек?"),
        correct=plain(n),
        wrongs=[(plain(n + 1), "calc"), (plain(n - 1), "formula"), (plain(S // (a1 + d)) if S // (a1 + d) not in (n, n + 1, n - 1) else plain(n + 3), "formula")],
        steps=[
            step(f"$S_n = \\frac{{2a_1 + (n - 1)d}}{{2}} \\cdot n = {S}$: ${d}n^{{2}} + {2*a1 - d}n - {2*S} = 0$.", f"$S_n = \\frac{{2a_1 + (n - 1)d}}{{2}} \\cdot n = {S}$: ${d}n^{{2}} + {2*a1 - d}n - {2*S} = 0$."),
            step(f"Натуральный корень: $n = {n}$ (второй корень отрицательный).", f"Натурал түбірі: $n = {n}$ (екінші түбірі теріс)."),
            step("Ошибка: потерять множитель 2 при переходе к квадратному уравнению.", "Қате: квадрат теңдеуге көшкенде 2 көбейткішін жоғалту.", True),
        ],
        difficulty=3,
        verify=f"(-(2*{a1}-{d})+sqrt((2*{a1}-{d})^2+8*{d}*{S}))/(2*{d})",
    )


# ================= 07 Анализ и моделирование =================

def der_value(r):
    a, b, c, d = nz(r, -4, 4), r.randint(-6, 6), r.randint(-9, 9), r.randint(-9, 9)
    x0 = nz(r, -3, 3)
    val = 3 * a * x0 * x0 + 2 * b * x0 + c
    fval = a * x0 ** 3 + b * x0 * x0 + c * x0 + d
    return single(
        prompt=T(f"Найдите $f'({x0})$, если $f(x) = {poly([a, b, c, d])}$.", f"$f(x) = {poly([a, b, c, d])}$ болса, $f'({x0})$ табыңыз."),
        correct=plain(val),
        wrongs=[(plain(fval) if fval != val else plain(val + 3), "condition"), (plain(3 * a * x0 * x0 + 2 * b * x0 + c + d) if d else plain(val - 2), "formula"), (plain(a * x0 * x0 + b * x0 + c) if a * x0 * x0 + b * x0 + c != val else plain(val + 1), "formula")],
        steps=[
            step(f"$f'(x) = {poly([3*a, 2*b, c])}$ (производная константы — 0).", f"$f'(x) = {poly([3*a, 2*b, c])}$ (тұрақтының туындысы — 0)."),
            step(f"$f'({x0}) = {val}$.", f"$f'({x0}) = {val}$."),
            step("Ошибка: подставить точку в саму функцию, а не в производную, или не умножить на показатель степени.", "Қате: нүктені туындыға емес, функцияның өзіне қою немесе дәреже көрсеткішіне көбейтпеу.", True),
        ],
        difficulty=1,
        verify=f"3*({a})*({x0})^2+2*({b})*({x0})+({c})",
    )


def tangent(r):
    a, b, c = nz(r, -3, 3), r.randint(-5, 5), r.randint(-6, 6)
    x0 = nz(r, -3, 3)
    k = 2 * a * x0 + b
    y0 = a * x0 * x0 + b * x0 + c
    m = y0 - k * x0
    return single(
        prompt=T(f"Касательная к графику $y = {poly([a, b, c])}$ в точке $x_0 = {x0}$ имеет вид $y = kx + m$. Найдите $m$.", f"$y = {poly([a, b, c])}$ графигіне $x_0 = {x0}$ нүктесінде жүргізілген жанама $y = kx + m$ түрінде. $m$ табыңыз."),
        correct=plain(m),
        wrongs=[(plain(k) if k != m else plain(m + 2), "condition"), (plain(y0 + k * x0) if y0 + k * x0 != m else plain(m - 1), "sign"), (plain(y0) if y0 != m else plain(m + 3), "formula")],
        steps=[
            step(f"$y({x0}) = {y0}$, $y'(x) = {poly([2*a, b])}$, $k = y'({x0}) = {k}$.", f"$y({x0}) = {y0}$, $y'(x) = {poly([2*a, b])}$, $k = y'({x0}) = {k}$."),
            step(f"$y = y_0 + k(x - x_0) = {y0} + {k}(x {sgn(-x0)})$, значит $m = {y0} - ({k}) \\cdot ({x0}) = {m}$.", f"$y = y_0 + k(x - x_0) = {y0} + {k}(x {sgn(-x0)})$, демек $m = {y0} - ({k}) \\cdot ({x0}) = {m}$."),
            step("Ошибка: раскрыть $k(x - x_0)$ с неверным знаком.", "Қате: $k(x - x_0)$ жақшасын қате таңбамен ашу.", True),
        ],
        difficulty=2,
        verify=f"({a})*({x0})^2+({b})*({x0})+({c})-(2*({a})*({x0})+({b}))*({x0})",
    )


def extremum(r):
    a = r.randint(1, 5)
    c = r.randint(-9, 9)
    kind = r.choice(["min", "max"])
    val = a if kind == "min" else -a
    q = "точку минимума" if kind == "min" else "точку максимума"
    qk = "минимум нүктесін" if kind == "min" else "максимум нүктесін"
    return single(
        prompt=T(f"Найдите {q} функции $f(x) = x^{{3}} - {3*a*a}x {sgn(c)}$.", f"$f(x) = x^{{3}} - {3*a*a}x {sgn(c)}$ функциясының {qk} табыңыз."),
        correct=plain(val),
        wrongs=[(plain(-val), "sign"), (plain(a * a), "formula"), (plain(val ** 3 - 3 * a * a * val + c), "condition")],
        steps=[
            step(f"$f'(x) = 3x^{{2}} - {3*a*a} = 3(x - {a})(x + {a})$, критические точки $\\pm {a}$.", f"$f'(x) = 3x^{{2}} - {3*a*a} = 3(x - {a})(x + {a})$, кризистік нүктелер $\\pm {a}$."),
            step(f"Знаки $f'$: $+, -, +$. В $-{a}$ — максимум, в ${a}$ — минимум. Ответ: ${val}$.", f"$f'$ таңбалары: $+, -, +$. $-{a}$ нүктесінде — максимум, ${a}$ нүктесінде — минимум. Жауабы: ${val}$."),
            step("Ошибки: перепутать максимум и минимум или дать значение функции вместо точки.", "Қателер: максимум мен минимумды шатастыру немесе нүктенің орнына функция мәнін беру.", True),
        ],
        difficulty=2,
        verify=(f"sqrt({3*a*a}/3)" if kind == "min" else f"-sqrt({3*a*a}/3)"),
    )


def integral_def(r):
    p, q = nz(r, -3, 3), r.randint(-4, 4)
    lo = r.randint(-2, 2)
    hi = r.randint(lo + 1, lo + 3)
    # ∫ (3p x^2 + 2q x) dx = p x^3 + q x^2
    F_ = lambda t: p * t ** 3 + q * t * t
    val = F_(hi) - F_(lo)
    inner = poly([3 * p, 2 * q, 0])
    return single(
        prompt=T(f"Вычислите $\\int_{{{lo}}}^{{{hi}}} ({inner})\\,dx$.", f"$\\int_{{{lo}}}^{{{hi}}} ({inner})\\,dx$ есептеңіз."),
        correct=plain(val),
        wrongs=[(plain(F_(lo) - F_(hi)) if val else "1", "sign"), (plain(F_(hi)) if F_(hi) != val else plain(val + 2), "formula"), (plain((6 * p * hi + 2 * q) - (6 * p * lo + 2 * q)) if (6 * p * hi + 2 * q) - (6 * p * lo + 2 * q) not in (val, F_(hi), F_(lo) - F_(hi)) else plain(val + 5), "formula")],
        steps=[
            step(f"Первообразная: $F(x) = {poly([p, q, 0, 0])}$.", f"Алғашқы функция: $F(x) = {poly([p, q, 0, 0])}$."),
            step(f"$F({hi}) - F({lo}) = {F_(hi)} - ({F_(lo)}) = {val}$.", f"$F({hi}) - F({lo}) = {F_(hi)} - ({F_(lo)}) = {val}$."),
            step("Ошибки: вычитать в обратном порядке или продифференцировать вместо интегрирования.", "Қателер: кері ретпен азайту немесе интегралдаудың орнына дифференциалдау.", True),
        ],
        difficulty=1,
        verify=f"({p})*({hi})^3+({q})*({hi})^2-(({p})*({lo})^3+({q})*({lo})^2)",
    )


def area_parabola(r):
    k = r.randint(1, 6)
    val = Fr(k ** 3, 6)
    return single(
        prompt=T(f"Найдите площадь фигуры, ограниченной линиями $y = x^{{2}}$ и $y = {k if k != 1 else ''}x$.", f"$y = x^{{2}}$ және $y = {k if k != 1 else ''}x$ сызықтарымен шектелген фигураның ауданын табыңыз."),
        correct=opt(val),
        wrongs=[(opt(Fr(k ** 3, 3)), "formula"), (opt(Fr(k ** 3, 2)), "formula"), (opt(-val), "sign")],
        steps=[
            step(f"Точки пересечения: $x^{{2}} = {k}x$, $x = 0$ и $x = {k}$; на $[0; {k}]$ прямая выше параболы.", f"Қиылысу нүктелері: $x^{{2}} = {k}x$, $x = 0$ және $x = {k}$; $[0; {k}]$ аралығында түзу параболадан жоғары."),
            step(f"$S = \\int_{{0}}^{{{k}}} ({k}x - x^{{2}})\\,dx = \\frac{{{k}^{{3}}}}{{2}} - \\frac{{{k}^{{3}}}}{{3}} = {tex(val)}$.", f"$S = \\int_{{0}}^{{{k}}} ({k}x - x^{{2}})\\,dx = \\frac{{{k}^{{3}}}}{{2}} - \\frac{{{k}^{{3}}}}{{3}} = {tex(val)}$."),
            step("Ошибка: вычесть из параболы прямую (площадь получится отрицательной) или посчитать только одну из частей.", "Қате: параболадан түзуді азайту (аудан теріс шығады) немесе тек бір бөлігін есептеу.", True),
        ],
        difficulty=3,
        verify=f"{k}^3/6",
    )


def motion(r):
    a, b, c = r.randint(1, 3), r.randint(-6, 6), r.randint(1, 12)
    t0 = r.randint(1, 5)
    v = 3 * a * t0 * t0 + 2 * b * t0 + c
    s = a * t0 ** 3 + b * t0 * t0 + c * t0
    acc = 6 * a * t0 + 2 * b
    return single(
        prompt=T(f"Точка движется по закону $s(t) = {poly([a, b, c, 0], 't')}$ ($s$ — в метрах, $t$ — в секундах). Найдите скорость в момент $t = {t0}$ с (м/с).",
                 f"Нүкте $s(t) = {poly([a, b, c, 0], 't')}$ заңы бойынша қозғалады ($s$ — метрмен, $t$ — секундпен). $t = {t0}$ с кездегі жылдамдықты табыңыз (м/с)."),
        correct=plain(v),
        wrongs=[(plain(s) if s != v else plain(v + 4), "condition"), (plain(acc) if acc not in (v, s) else plain(v + 1), "condition"), (plain(a * t0 * t0 + b * t0 + c) if a * t0 * t0 + b * t0 + c not in (v, s, acc) else plain(v + 2), "formula")],
        steps=[
            step(f"Скорость — производная пути: $v(t) = s'(t) = {poly([3*a, 2*b, c], 't')}$.", f"Жылдамдық — жолдың туындысы: $v(t) = s'(t) = {poly([3*a, 2*b, c], 't')}$."),
            step(f"$v({t0}) = {v}$ м/с.", f"$v({t0}) = {v}$ м/с."),
            step("Ошибка: дать путь $s(t_0)$ или ускорение $s''(t_0)$ вместо скорости.", "Қате: жылдамдықтың орнына $s(t_0)$ жолын немесе $s''(t_0)$ үдеуін беру.", True),
        ],
        difficulty=2,
        verify=f"3*{a}*{t0}^2+2*({b})*{t0}+{c}",
    )



def abs_multi(r):
    a, b = nz(r, -6, 6), r.randint(1, 7)
    roots = [a - b, a + b]
    k = r.randint(1, 2)
    shown = r.sample(roots, k)
    pool = [v for v in range(-14, 15) if v not in roots]
    others = []
    for cand in [b - a, -a - b, a, b]:
        if cand not in roots and cand not in others:
            others.append(cand)
    while len(others) < 6 - k:
        v = r.choice(pool)
        if v not in others:
            others.append(v)
    others = others[: 6 - k]
    traps = ["sign" if v in (b - a, -a - b) else "formula" if v in (a, b) else "calc" for v in others]
    options = [(plain(v), True, None) for v in shown] + [(plain(v), False, t) for v, t in zip(others, traps)]
    r.shuffle(options)
    return multiple(
        prompt=T(f"Какие из чисел являются корнями уравнения $|x {sgn(-a)}| = {b}$? Выберите все верные ответы.", f"Қай сандар $|x {sgn(-a)}| = {b}$ теңдеуінің түбірі болады? Барлық дұрыс жауапты таңдаңыз."),
        options=options,
        steps=[step(f"$|x {sgn(-a)}| = {b} \\iff x {sgn(-a)} = {b}$ или $x {sgn(-a)} = -{b}$.", f"$|x {sgn(-a)}| = {b} \\iff x {sgn(-a)} = {b}$ немесе $x {sgn(-a)} = -{b}$."),
               step(f"Корни: ${a + b}$ и ${a - b}$.", f"Түбірлері: ${a + b}$ және ${a - b}$."),
               step("Ошибка: «снять» модуль и забыть второй случай с минусом.", "Қате: модульді «алып тастап», минусы бар екінші жағдайды ұмыту.", True)],
        difficulty=2,
        zero=f"abs(x-({a}))-{b}",
    )


def ineq_multi(r):
    r1, r2 = sorted(r.sample(range(-6, 8), 2))
    if r2 - r1 < 3:
        raise Skip()
    p, q = -(r1 + r2), r1 * r2
    inside = [v for v in range(r1 + 1, r2)]
    k = r.randint(1, min(3, len(inside)))
    shown = r.sample(inside, k)
    outs = [r1, r2] + [v for v in range(r1 - 4, r2 + 5) if v < r1 or v > r2]
    others = []
    for v in [r1, r2, -r1 if -r1 not in inside else None, -r2 if -r2 not in inside else None] + r.sample(outs, len(outs)):
        if v is not None and v not in inside and v not in others:
            others.append(v)
    others = others[: 6 - k]
    traps = ["condition" if v in (r1, r2) else "sign" for v in others]
    for v in shown:
        assert (v - r1) * (v - r2) < 0
    for v in others:
        assert (v - r1) * (v - r2) >= 0
    options = [(plain(v), True, None) for v in shown] + [(plain(v), False, t) for v, t in zip(others, traps)]
    r.shuffle(options)
    return multiple(
        prompt=T(f"Какие из чисел являются решениями неравенства ${poly([1, p, q])} < 0$? Выберите все верные ответы.", f"Қай сандар ${poly([1, p, q])} < 0$ теңсіздігінің шешімі болады? Барлық дұрыс жауапты таңдаңыз."),
        options=options,
        steps=[step(f"Корни трёхчлена: ${r1}$ и ${r2}$; решение: ${iv(r1, r2)}$.", f"Үшмүшенің түбірлері: ${r1}$ және ${r2}$; шешімі: ${iv(r1, r2)}$."),
               step(f"Подходят числа строго между ${r1}$ и ${r2}$.", f"${r1}$ мен ${r2}$ арасындағы сандар ғана жарайды."),
               step("Ошибка: включить сами корни — неравенство строгое, в них выражение равно 0.", "Қате: түбірлердің өзін қосу — теңсіздік қатаң, оларда өрнек 0-ге тең.", True)],
        difficulty=2,
    )


def quad_multi(r):
    r1, r2 = r.sample([v for v in range(-9, 10) if v != 0], 2)
    p, q = -(r1 + r2), r1 * r2
    k = r.randint(1, 2)
    shown = r.sample([r1, r2], k)
    cands = [-r1, -r2, p, q, r1 + r2]
    others = []
    for v in cands + r.sample(range(-12, 13), 25):
        if v not in (r1, r2) and v not in others:
            others.append(v)
    others = others[: 6 - k]
    traps = ["sign" if v in (-r1, -r2) else "formula" if v in (p, q, r1 + r2) else "calc" for v in others]
    options = [(plain(v), True, None) for v in shown] + [(plain(v), False, t) for v, t in zip(others, traps)]
    r.shuffle(options)
    return multiple(
        prompt=T(f"Какие из чисел являются корнями уравнения ${poly([1, p, q])} = 0$? Выберите все верные ответы.", f"Қай сандар ${poly([1, p, q])} = 0$ теңдеуінің түбірі болады? Барлық дұрыс жауапты таңдаңыз."),
        options=options,
        steps=[step(f"По Виету: $x_1 + x_2 = {-p}$, $x_1x_2 = {q}$, корни ${r1}$ и ${r2}$.", f"Виет бойынша: $x_1 + x_2 = {-p}$, $x_1x_2 = {q}$, түбірлері ${r1}$ және ${r2}$."),
               step(f"В списке корни: {', '.join(plain(v) for v in sorted(shown))}.", f"Тізімдегі түбірлер: {', '.join(plain(v) for v in sorted(shown))}."),
               step("Ошибка: взять корни с противоположным знаком (сумма корней равна $-p$, а не $p$).", "Қате: түбірлерді қарама-қарсы таңбамен алу (түбірлер қосындысы $p$ емес, $-p$).", True)],
        difficulty=1,
        zero=f"x^2+({p})*x+({q})",
    )


def ap_member_multi(r):
    a1, d = r.randint(-5, 10), r.randint(2, 7)
    members = [a1 + d * k for k in range(1, 30)]
    k = r.randint(1, 3)
    shown = r.sample(members[3:20], k)
    others = []
    for v in [m + 1 for m in members[3:20]] + [m - 1 for m in members[3:20]]:
        if v not in members and v not in others and v > a1:
            others.append(v)
    others = r.sample(others, 6 - k)
    options = [(plain(v), True, None) for v in shown] + [(plain(v), False, "calc") for v in others]
    r.shuffle(options)
    return multiple(
        prompt=T(f"Арифметическая прогрессия: $a_1 = {a1}$, $d = {d}$. Какие из чисел являются её членами? Выберите все верные ответы.", f"Арифметикалық прогрессия: $a_1 = {a1}$, $d = {d}$. Қай сандар оның мүшесі болады? Барлық дұрыс жауапты таңдаңыз."),
        options=options,
        steps=[step(f"$a_n = {a1} + {d}(n - 1)$; число $x$ — член прогрессии, если $\\frac{{x - ({a1})}}{{{d}}}$ — целое неотрицательное.", f"$a_n = {a1} + {d}(n - 1)$; $\\frac{{x - ({a1})}}{{{d}}}$ бүтін теріс емес сан болса, $x$ — прогрессия мүшесі."),
               step("Проверяем: " + ", ".join(f"{v}: ({v} − {a1}) : {d} = {plain(Fr(v - a1, d))}" for v in sorted(shown)) + ".", "Тексереміз: " + ", ".join(f"{v}: ({v} − {a1}) : {d} = {plain(Fr(v - a1, d))}" for v in sorted(shown)) + "."),
               step("Ошибка: проверять делимость самого числа на $d$, забыв вычесть $a_1$.", "Қате: $a_1$-ді азайтуды ұмытып, санның өзін $d$-ға бөлінуін тексеру.", True)],
        difficulty=2,
        zero=f"sin(pi*(x-({a1}))/{d})",
    )

TEMPLATES = {
    "eq-basic": [(abs_multi, 4), (quad_multi, 5), (eq_linear, 5), (eq_quadratic_big, 4), (eq_vieta_squares, 4), (eq_rational_odz, 4), (eq_fraction, 3), (eq_cubic_multi, 3), (eq_match, 3)],
    "eq-trig-irr": [(trig_eq_basic, 12), (trig_count_roots, 8), (irr_simple, 9), (irr_extraneous, 8)],
    "eq-exp-log": [(exp_simple, 6), (exp_diff_base, 6), (log_simple, 6), (log_sum_odz, 6), (exp_quadratic, 6), (log_value, 5)],
    "sys-linear": [(sys_lin, 8), (sys_nonlin, 6), (sys_word, 6), (sys_match, 4)],
    "sys-other": [(sys_exp, 9), (sys_log, 10), (sys_root, 9), (sys_exp_lin, 9)],
    "ineq-basic": [(ineq_multi, 5), (ineq_linear, 6), (ineq_quad, 6), (ineq_quad_count, 6), (ineq_exp, 6), (ineq_log, 6)],
    "sys-ineq": [(sysineq_linear, 8), (sysineq_int_sum, 8), (sysineq_quad, 8), (sysineq_exp_log, 8)],
    "progressions": [(ap_member_multi, 5), (ap_term, 5), (ap_sum, 5), (gp_term, 5), (ap_find, 5), (gp_sum, 4), (gp_infinite, 4), (prog_match, 4), (ap_n_from_sum, 4)],
    "analysis-modeling": [(der_value, 5), (tangent, 5), (extremum, 5), (integral_def, 5), (area_parabola, 4), (motion, 5)],
}
