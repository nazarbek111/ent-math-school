"""Раздел 01 «Числа»: радикалы, степени, тригонометрия, алгебраические преобразования."""
from fractions import Fraction as Fr
import math
import sympy as sp
from core import *

SQF = [2, 3, 5, 6, 7, 10, 11]


def rad_simplify(r):
    k, m = r.randint(2, 7), r.choice(SQF)
    n = k * k * m
    return single(
        prompt=T(f"Упростите выражение $\\sqrt{{{n}}}$.", f"$\\sqrt{{{n}}}$ өрнегін ықшамдаңыз."),
        correct=f"${k}\\sqrt{{{m}}}$",
        wrongs=[(f"${k*k}\\sqrt{{{m}}}$", "formula"), (f"${m}\\sqrt{{{k}}}$", "calc"), (f"${k+1}\\sqrt{{{m}}}$", "calc")],
        steps=[
            step(f"Разложим подкоренное число: ${n} = {k*k} \\cdot {m}$, где ${k*k} = {k}^{{2}}$.", f"Түбір астындағы санды жіктейміз: ${n} = {k*k} \\cdot {m}$, мұнда ${k*k} = {k}^{{2}}$."),
            step(f"Выносим множитель из-под корня: $\\sqrt{{{k*k} \\cdot {m}}} = {k}\\sqrt{{{m}}}$.", f"Көбейткішті түбір астынан шығарамыз: $\\sqrt{{{k*k} \\cdot {m}}} = {k}\\sqrt{{{m}}}$."),
            step(f"Типичная ошибка: вынести ${k*k}$, а не $\\sqrt{{{k*k}}} = {k}$.", f"Типтік қате: $\\sqrt{{{k*k}}} = {k}$ орнына ${k*k}$-ті шығару.", True),
        ],
        difficulty=1,
        verify=f"sqrt({n})",
    )


def rad_product(r):
    m = r.choice([2, 3, 5, 6, 7])
    a, b = r.randint(1, 4), r.randint(2, 5)
    if a == b:
        raise Skip()
    x, y = a * a * m, b * b * m
    val = a * b * m
    return single(
        prompt=T(f"Найдите значение выражения $\\sqrt{{{x}}} \\cdot \\sqrt{{{y}}}$.", f"$\\sqrt{{{x}}} \\cdot \\sqrt{{{y}}}$ өрнегінің мәнін табыңыз."),
        correct=plain(val),
        wrongs=[(f"$\\sqrt{{{x + y}}}$", "formula"), (plain(val * val), "formula"), (plain(val + m), "calc")],
        steps=[
            step(f"$\\sqrt{{{x}}} \\cdot \\sqrt{{{y}}} = \\sqrt{{{x} \\cdot {y}}} = \\sqrt{{{x*y}}}$.", f"$\\sqrt{{{x}}} \\cdot \\sqrt{{{y}}} = \\sqrt{{{x} \\cdot {y}}} = \\sqrt{{{x*y}}}$."),
            step(f"${x*y} = {val}^{{2}}$, значит корень равен ${val}$.", f"${x*y} = {val}^{{2}}$, демек түбір ${val}$-ге тең."),
            step("Ошибка: сложить подкоренные числа — корень произведения равен произведению корней, а не сумме.", "Қате: түбір астындағы сандарды қосу — көбейтіндінің түбірі түбірлердің көбейтіндісіне тең, қосындысына емес.", True),
        ],
        difficulty=1,
        verify=f"sqrt({x})*sqrt({y})",
    )


def rad_conj(r):
    a, b = r.sample([2, 3, 5, 6, 7, 10, 11, 13], 2)
    if a < b:
        a, b = b, a
    k = r.randint(1, 3)
    A = f"{k}\\sqrt{{{a}}}" if k > 1 else f"\\sqrt{{{a}}}"
    val = k * k * a - b
    return single(
        prompt=T(f"Вычислите $({A} - \\sqrt{{{b}}})({A} + \\sqrt{{{b}}})$.", f"$({A} - \\sqrt{{{b}}})({A} + \\sqrt{{{b}}})$ есептеңіз."),
        correct=plain(val),
        wrongs=[(plain(-val), "sign"), (plain(k * k * a + b), "formula"), (plain(k * a - b), "formula")],
        steps=[
            step("Это разность квадратов: $(u - v)(u + v) = u^{2} - v^{2}$.", "Бұл квадраттар айырмасы: $(u - v)(u + v) = u^{2} - v^{2}$."),
            step(f"$({A})^{{2}} = {k*k*a}$, $(\\sqrt{{{b}}})^{{2}} = {b}$.", f"$({A})^{{2}} = {k*k*a}$, $(\\sqrt{{{b}}})^{{2}} = {b}$."),
            step(f"Ответ: ${k*k*a} - {b} = {val}$." + (f" Ошибка: возвести в квадрат только корень и забыть множитель ${k}$." if k > 1 else " Ошибка: поставить знак «+» между квадратами."),
                 f"Жауабы: ${k*k*a} - {b} = {val}$." + (f" Қате: тек түбірді квадраттап, ${k}$ көбейткішін ұмыту." if k > 1 else " Қате: квадраттар арасына «+» қою."), True),
        ],
        difficulty=2,
        verify=f"({k}*sqrt({a})-sqrt({b}))*({k}*sqrt({a})+sqrt({b}))",
    )


def rad_rationalize(r):
    b = r.choice([2, 3, 5, 6, 7])
    k = r.randint(2, 5)
    a = k * b
    return single(
        prompt=T(f"Освободитесь от иррациональности в знаменателе: $\\frac{{{a}}}{{\\sqrt{{{b}}}}}$.", f"Бөлімдегі иррационалдықтан құтылыңыз: $\\frac{{{a}}}{{\\sqrt{{{b}}}}}$."),
        correct=f"${k}\\sqrt{{{b}}}$",
        wrongs=[(f"${a}\\sqrt{{{b}}}$", "formula"), (f"$\\sqrt{{{k}}}$", "calc"), (f"${k*b*b}\\sqrt{{{b}}}$" if k * b * b != a else f"${k+1}\\sqrt{{{b}}}$", "formula")],
        steps=[
            step(f"Умножим числитель и знаменатель на $\\sqrt{{{b}}}$: $\\frac{{{a}\\sqrt{{{b}}}}}{{{b}}}$.", f"Алым мен бөлімді $\\sqrt{{{b}}}$-ге көбейтеміз: $\\frac{{{a}\\sqrt{{{b}}}}}{{{b}}}$."),
            step(f"Сокращаем: $\\frac{{{a}}}{{{b}}} = {k}$, получаем ${k}\\sqrt{{{b}}}$.", f"Қысқартамыз: $\\frac{{{a}}}{{{b}}} = {k}$, ${k}\\sqrt{{{b}}}$ шығады."),
            step(f"Ошибка: умножить числитель на $\\sqrt{{{b}}}$ и не разделить на ${b}$.", f"Қате: алымды $\\sqrt{{{b}}}$-ге көбейтіп, ${b}$-ге бөлмеу.", True),
        ],
        difficulty=2,
        verify=f"{a}/sqrt({b})",
    )


def rad_fractions(r):
    p, q = r.randint(1, 5), r.choice([2, 3, 4, 5, 6])
    s, t = r.randint(1, 5), r.choice([3, 4, 6, 8, 9])
    if Fr(p, q).denominator == 1 or Fr(s, t).denominator == 1 or q == t:
        raise Skip()
    m = r.choice([2, 3, 4, 6, 12])
    val = (Fr(p, q) + Fr(s, t)) * m
    wrong1 = Fr(p + s, q + t) * m
    wrong2 = Fr(p, q) + Fr(s, t) * m
    wrong3 = (Fr(p, q) - Fr(s, t)) * m
    return single(
        prompt=T(f"Вычислите $\\left(\\frac{{{p}}}{{{q}}} + \\frac{{{s}}}{{{t}}}\\right) \\cdot {m}$.", f"$\\left(\\frac{{{p}}}{{{q}}} + \\frac{{{s}}}{{{t}}}\\right) \\cdot {m}$ есептеңіз."),
        correct=opt(val),
        wrongs=[(opt(wrong1), "formula"), (opt(wrong2), "calc"), (opt(wrong3), "sign")],
        steps=[
            step(f"Приводим к общему знаменателю: $\\frac{{{p}}}{{{q}}} + \\frac{{{s}}}{{{t}}} = {tex(Fr(p, q) + Fr(s, t))}$.", f"Ортақ бөлімге келтіреміз: $\\frac{{{p}}}{{{q}}} + \\frac{{{s}}}{{{t}}} = {tex(Fr(p, q) + Fr(s, t))}$."),
            step(f"Умножаем на ${m}$: ${tex(val)}$.", f"${m}$-ге көбейтеміз: ${tex(val)}$."),
            step("Ошибка: сложить отдельно числители и знаменатели.", "Қате: алымдарды және бөлімдерді бөлек қосу.", True),
        ],
        difficulty=1,
        verify=f"({p}/{q}+{s}/{t})*{m}",
    )


def rad_abs(r):
    a = r.choice([2, 3, 5, 6, 7])
    n = r.randint(2, 4)
    # sqrt((sqrt(a) - n)^2) = |sqrt(a)-n|
    if n * n == a:
        raise Skip()
    big = n * n > a
    corr = f"${n} - \\sqrt{{{a}}}$" if big else f"$\\sqrt{{{a}}} - {n}$"
    wrong = f"$\\sqrt{{{a}}} - {n}$" if big else f"${n} - \\sqrt{{{a}}}$"
    return single(
        prompt=T(f"Упростите $\\sqrt{{(\\sqrt{{{a}}} - {n})^{{2}}}}$.", f"$\\sqrt{{(\\sqrt{{{a}}} - {n})^{{2}}}}$ ықшамдаңыз."),
        correct=corr,
        wrongs=[(wrong, "sign"), (f"${n} + \\sqrt{{{a}}}$", "formula"), (plain(a - n), "calc")],
        steps=[
            step("$\\sqrt{u^{2}} = |u|$ — корень из квадрата равен модулю.", "$\\sqrt{u^{2}} = |u|$ — квадраттың түбірі модульге тең."),
            step(f"Сравним: ${n} = \\sqrt{{{n*n}}}$ {'>' if big else '<'} $\\sqrt{{{a}}}$, значит $\\sqrt{{{a}}} - {n}$ {'< 0' if big else '> 0'}.", f"Салыстырамыз: ${n} = \\sqrt{{{n*n}}}$ {'>' if big else '<'} $\\sqrt{{{a}}}$, демек $\\sqrt{{{a}}} - {n}$ {'< 0' if big else '> 0'}."),
            step(f"Модуль {'меняет знак' if big else 'не меняет выражение'}: ответ {corr}. Ошибка: просто «снять» корень и квадрат без модуля.", f"Модуль {'таңбаны өзгертеді' if big else 'өрнекті өзгертпейді'}: жауабы {corr}. Қате: модульсіз түбір мен квадратты жай «алып тастау».", True),
        ],
        difficulty=2 if big else 1,
        verify=f"abs(sqrt({a})-{n})",
    )


# ---------- степени ----------

def pow_rules(r):
    a = r.choice([2, 3, 5])
    m, n, k = r.randint(2, 9), r.randint(2, 6), r.randint(1, 9)
    e = m + n - k
    if not 0 <= e <= (6 if a == 2 else 4 if a == 3 else 3):
        raise Skip()
    val = a ** e
    w1 = Fr(a) ** (m * n - k) if 0 <= m * n - k <= 12 else None
    wrongs = [(plain(a ** (m + n + k)) if a ** (m + n + k) < 10**7 else f"${a}^{{{m+n+k}}}$", "sign"), (plain(a * e), "calc")]
    wrongs.append((plain(w1) if w1 is not None and w1 < 10**7 else f"${a}^{{{m*n-k}}}$", "formula"))
    return single(
        prompt=T(f"Найдите значение выражения $\\frac{{{a}^{{{m}}} \\cdot {a}^{{{n}}}}}{{{a}^{{{k}}}}}$.", f"$\\frac{{{a}^{{{m}}} \\cdot {a}^{{{n}}}}}{{{a}^{{{k}}}}}$ өрнегінің мәнін табыңыз."),
        correct=plain(val),
        wrongs=wrongs,
        steps=[
            step(f"При умножении показатели складываются: ${a}^{{{m}}} \\cdot {a}^{{{n}}} = {a}^{{{m+n}}}$.", f"Көбейткенде дәреже көрсеткіштері қосылады: ${a}^{{{m}}} \\cdot {a}^{{{n}}} = {a}^{{{m+n}}}$."),
            step(f"При делении вычитаются: ${a}^{{{m+n}}} : {a}^{{{k}}} = {a}^{{{e}}} = {val}$.", f"Бөлгенде азаяды: ${a}^{{{m+n}}} : {a}^{{{k}}} = {a}^{{{e}}} = {val}$."),
            step("Ошибка: перемножить показатели вместо сложения.", "Қате: көрсеткіштерді қосудың орнына көбейту.", True),
        ],
        difficulty=1,
        verify=f"{a}^{m}*{a}^{n}/{a}^{k}",
    )


def pow_negative(r):
    p, q = r.sample([1, 2, 3, 4, 5], 2)
    n = r.randint(2, 3)
    if Fr(q, p) ** n > 200:
        raise Skip()
    base = Fr(p, q)
    val = (1 / base) ** n
    return single(
        prompt=T(f"Вычислите $\\left({tex(base)}\\right)^{{-{n}}}$.", f"$\\left({tex(base)}\\right)^{{-{n}}}$ есептеңіз."),
        correct=opt(val),
        wrongs=[(opt(-val), "sign"), (opt(base ** n), "formula"), (opt(-(base ** n)) if -(base ** n) != -val else opt(val + 1), "sign")],
        steps=[
            step("Отрицательный показатель переворачивает дробь: $a^{-n} = \\left(\\frac{1}{a}\\right)^{n}$.", "Теріс көрсеткіш бөлшекті төңкереді: $a^{-n} = \\left(\\frac{1}{a}\\right)^{n}$."),
            step(f"$\\left({tex(1 / base)}\\right)^{{{n}}} = {tex(val)}$.", f"$\\left({tex(1 / base)}\\right)^{{{n}}} = {tex(val)}$."),
            step("Ошибка: решить, что минус в показателе делает число отрицательным.", "Қате: көрсеткіштегі минус санды теріс етеді деп ойлау.", True),
        ],
        difficulty=1,
        verify=f"({p}/{q})^(-{n})",
    )


def pow_fractional(r):
    choices = [(8, 3), (27, 3), (16, 4), (81, 4), (32, 5), (64, 3), (125, 3), (16, 2), (25, 2), (36, 2), (49, 2), (64, 2)]
    (x, k), (y, l) = r.sample(choices, 2)
    a, b = r.randint(1, 3), r.randint(1, 3)
    if math.gcd(a, k) != 1 or math.gcd(b, l) != 1 or (a == 1 and b == 1):
        raise Skip()
    rx, ry = round(x ** (1 / k)), round(y ** (1 / l))
    v1, v2 = rx ** a, ry ** b
    val = v1 + v2
    if val > 600:
        raise Skip()
    w = Fr(x * a, k) + Fr(y * b, l)
    return single(
        prompt=T(f"Вычислите ${x}^{{\\frac{{{a}}}{{{k}}}}} + {y}^{{\\frac{{{b}}}{{{l}}}}}$.", f"${x}^{{\\frac{{{a}}}{{{k}}}}} + {y}^{{\\frac{{{b}}}{{{l}}}}}$ есептеңіз."),
        correct=plain(val),
        wrongs=[(opt(w), "formula"), (plain(rx * a + ry * b) if rx * a + ry * b != val else plain(val + 2), "formula"), (plain(rx + ry) if rx + ry != val else plain(val - 1), "calc")],
        steps=[
            step(f"$a^{{\\frac{{m}}{{n}}}} = (\\sqrt[n]{{a}})^{{m}}$: $\\sqrt[{k}]{{{x}}} = {rx}$, $\\sqrt[{l}]{{{y}}} = {ry}$.", f"$a^{{\\frac{{m}}{{n}}}} = (\\sqrt[n]{{a}})^{{m}}$: $\\sqrt[{k}]{{{x}}} = {rx}$, $\\sqrt[{l}]{{{y}}} = {ry}$."),
            step(f"${rx}{'^{' + str(a) + '}' if a != 1 else ''} + {ry}{'^{' + str(b) + '}' if b != 1 else ''} = {v1} + {v2} = {val}$.", f"${rx}{'^{' + str(a) + '}' if a != 1 else ''} + {ry}{'^{' + str(b) + '}' if b != 1 else ''} = {v1} + {v2} = {val}$."),
            step("Ошибка: умножить основание на дробный показатель вместо извлечения корня.", "Қате: түбір шығарудың орнына негізді бөлшек көрсеткішке көбейту.", True),
        ],
        difficulty=2,
        verify=f"{x}^({a}/{k})+{y}^({b}/{l})",
    )


def pow_factor(r):
    a = r.choice([2, 3, 5])
    n = r.randint(3, 20)
    j = r.randint(1, 3)
    # (a^{n+j} - a^{n}) / a^{n-1} = a(a^j - 1)
    val = a * (a ** j - 1)
    return single(
        prompt=T(f"Найдите значение $\\frac{{{a}^{{{n+j}}} - {a}^{{{n}}}}}{{{a}^{{{n-1}}}}}$.", f"$\\frac{{{a}^{{{n+j}}} - {a}^{{{n}}}}}{{{a}^{{{n-1}}}}}$ мәнін табыңыз."),
        correct=plain(val),
        wrongs=[(plain(a ** (j + 1)), "formula"), (plain(a ** j - 1), "calc"), (plain(a * (a ** j + 1)), "sign")],
        steps=[
            step(f"Вынесем ${a}^{{{n}}}$ в числителе: ${a}^{{{n}}}({a}^{{{j}}} - 1)$.", f"Алымдағы ${a}^{{{n}}}$-ді жақша сыртына шығарамыз: ${a}^{{{n}}}({a}^{{{j}}} - 1)$."),
            step(f"Делим на ${a}^{{{n-1}}}$: остаётся ${a}({a}^{{{j}}} - 1) = {a} \\cdot {a**j - 1} = {val}$.", f"${a}^{{{n-1}}}$-ге бөлеміз: ${a}({a}^{{{j}}} - 1) = {a} \\cdot {a**j - 1} = {val}$ қалады."),
            step("Ошибка: «сократить» разность по частям, будто это произведение.", "Қате: айырманы көбейтінді сияқты бөліктеп «қысқарту».", True),
        ],
        difficulty=3,
        verify=f"({a}^{n+j}-{a}^{n})/{a}^{n-1}",
    )


def pow_match(r):
    exps = r.sample([(2, 5), (3, 4), (5, 3), (4, 3), (2, 7), (10, 3), (6, 2), (7, 2)], 2)
    neg = r.randint(0, 1)
    pairs, vp = [], []
    for b, e in exps:
        pairs.append((f"${b}^{{{e}}}$", plain(b ** e)))
        vp.append((f"${b}^{{{e}}}$", f"{b}^{e}"))
    (b1, e1), (b2, e2) = exps
    distr = [plain(b1 * e1), plain(b2 * e2), plain(b1 ** (e1 - 1))]
    return matching(
        prompt=T("Установите соответствие: степень → значение.", "Сәйкестікті орнатыңыз: дәреже → мән."),
        pairs=pairs,
        distractors=distr,
        steps=[
            step(f"${b1}^{{{e1}}}$ — это ${e1}$ множителей по ${b1}$: ${b1**e1}$.", f"${b1}^{{{e1}}}$ — ${b1}$-ден ${e1}$ көбейткіш: ${b1**e1}$."),
            step(f"${b2}^{{{e2}}} = {b2**e2}$.", f"${b2}^{{{e2}}} = {b2**e2}$."),
            step(f"Ловушка: ${b1*e1}$ и ${b2*e2}$ — это умножение основания на показатель, а не степень.", f"Тұзақ: ${b1*e1}$ және ${b2*e2}$ — дәреже емес, негізді көрсеткішке көбейту.", True),
        ],
        difficulty=1,
        verify_pairs=vp,
    )


# ---------- тригонометрия ----------

TRIG = {
    # угол в градусах: (sin, cos, tg) как sympy
    30: (sp.Rational(1, 2), sp.sqrt(3) / 2, sp.sqrt(3) / 3),
    45: (sp.sqrt(2) / 2, sp.sqrt(2) / 2, sp.Integer(1)),
    60: (sp.sqrt(3) / 2, sp.Rational(1, 2), sp.sqrt(3)),
}


def sptex(v):
    v = sp.nsimplify(v)
    return sp.latex(v).replace("\\left(", "(").replace("\\right)", ")")


def spopt(v):
    """Вариант для чисел вида a + b√m (рациональные a, b): юникодом, чтобы его разбирал verify."""
    v = sp.nsimplify(v)
    if v.is_Rational:
        return opt(Fr(int(v.p), int(v.q)))
    A = sp.Rational(0)
    B, m = None, None
    for term in sp.Add.make_args(sp.expand(v)):
        if term.is_Rational:
            A += term
        else:
            coef, rest = term.as_coeff_Mul()
            if not (rest.is_Pow and rest.exp == sp.Rational(1, 2) and rest.base.is_Integer):
                raise Skip("неподдерживаемая форма")
            if m is not None and m != int(rest.base):
                raise Skip("два разных корня")
            m = int(rest.base)
            B = (B or 0) + coef
    if B is None or B == 0:
        return opt(Fr(int(A.p), int(A.q)))
    d = sp.ilcm(sp.Rational(A).q, sp.Rational(B).q)
    a, b = int(A * d), int(B * d)
    bt = ("" if abs(b) == 1 else str(abs(b))) + f"√{m}"
    if a == 0:
        num = ("−" if b < 0 else "") + bt
        return num if d == 1 else f"{num}/{d}"
    num = f"{plain(a)} {'+' if b > 0 else '−'} {bt}"
    return num if d == 1 else f"({num})/{d}"


def spexpr(v):
    return str(sp.nsimplify(v)).replace("**", "^")


def trig_values(r):
    f1, f2 = r.choice([("sin", "cos"), ("cos", "sin"), ("tg", "sin"), ("sin", "tg")])
    a1, a2 = r.choice(list(TRIG)), r.choice(list(TRIG))
    k1, k2 = r.randint(1, 4), r.randint(1, 4)
    idx = {"sin": 0, "cos": 1, "tg": 2}
    v1, v2 = TRIG[a1][idx[f1]], TRIG[a2][idx[f2]]
    val = sp.nsimplify(k1 * v1 + k2 * v2)
    w1 = sp.nsimplify(k1 * TRIG[a1][(idx[f1] + 1) % 2 if f1 != "tg" else 0] + k2 * v2)
    w2 = sp.nsimplify(k1 * v1 - k2 * v2)
    w3 = sp.nsimplify(k1 * v1 + k2 * TRIG[a2][(idx[f2] + 1) % 2 if f2 != "tg" else 0])
    fm = lambda f, a: f"\\{f} {a}^{{\\circ}}" if f != "tg" else f"\\operatorname{{tg}} {a}^{{\\circ}}"
    K = lambda k: "" if k == 1 else str(k)
    e1 = f"{K(k1)}{fm(f1, a1)} + {K(k2)}{fm(f2, a2)}"
    fx = lambda f: {"sin": "sin", "cos": "cos", "tg": "tan"}[f]
    return single(
        prompt=T(f"Вычислите ${e1}$.", f"${e1}$ есептеңіз."),
        correct=spopt(val),
        wrongs=[(spopt(w1), "formula"), (spopt(w2), "sign"), (spopt(w3), "formula")],
        steps=[
            step(f"По таблице: ${fm(f1, a1)} = {sptex(v1)}$, ${fm(f2, a2)} = {sptex(v2)}$.", f"Кесте бойынша: ${fm(f1, a1)} = {sptex(v1)}$, ${fm(f2, a2)} = {sptex(v2)}$."),
            step(f"${K(k1) or '1'} \\cdot {sptex(v1)} + {K(k2) or '1'} \\cdot {sptex(v2)} = {sptex(val)}$.", f"${K(k1) or '1'} \\cdot {sptex(v1)} + {K(k2) or '1'} \\cdot {sptex(v2)} = {sptex(val)}$."),
            step("Ошибка: перепутать синус и косинус углов 30° и 60°.", "Қате: 30° пен 60° бұрыштарының синусы мен косинусын шатастыру.", True),
        ],
        difficulty=1,
        verify=f"{k1}*{fx(f1)}({a1}*pi/180)+{k2}*{fx(f2)}({a2}*pi/180)",
    )


TRIPLES = [(3, 4, 5), (5, 12, 13), (8, 15, 17), (7, 24, 25), (20, 21, 29)]
QUARTERS = {2: ("II", (-1, 1)), 3: ("III", (-1, -1)), 4: ("IV", (1, -1)), 1: ("I", (1, 1))}  # знаки (cos, sin)


def trig_from_sin(r):
    a, b, c = r.choice(TRIPLES)
    if r.random() < 0.5:
        a, b = b, a
    qn = r.choice([1, 2, 3, 4])
    qname, (cs, ss) = QUARTERS[qn]
    sin, cos = Fr(ss * a, c), Fr(cs * b, c)
    ask = r.choice(["cos", "tg"])
    ans = cos if ask == "cos" else sin / cos
    wrong_sign = -ans
    wrong_formula = Fr(cs * a, c) if ask == "cos" else cos / sin
    wrong_calc = Fr(cs * (c - a), c) if ask == "cos" else Fr(ss * a, b + c)
    qkz = {1: "I", 2: "II", 3: "III", 4: "IV"}[qn]
    ru_ask = "$\\cos\\alpha$" if ask == "cos" else "$\\operatorname{tg}\\alpha$"
    return single(
        prompt=T(f"Известно, что $\\sin\\alpha = {tex(sin)}$ и $\\alpha$ — угол {qname} четверти. Найдите {ru_ask}.",
                 f"$\\sin\\alpha = {tex(sin)}$ және $\\alpha$ — {qkz} ширектің бұрышы. {ru_ask} табыңыз."),
        correct=opt(ans),
        wrongs=[(opt(wrong_sign), "sign"), (opt(wrong_formula), "formula"), (opt(wrong_calc), "calc")],
        steps=[
            step(f"$\\cos^{{2}}\\alpha = 1 - \\sin^{{2}}\\alpha = 1 - {tex(sin*sin)} = {tex(1 - sin*sin)}$, $|\\cos\\alpha| = {tex(abs(cos))}$.",
                 f"$\\cos^{{2}}\\alpha = 1 - \\sin^{{2}}\\alpha = 1 - {tex(sin*sin)} = {tex(1 - sin*sin)}$, $|\\cos\\alpha| = {tex(abs(cos))}$."),
            step(f"В {qname} четверти косинус {'положителен' if cs > 0 else 'отрицателен'}: $\\cos\\alpha = {tex(cos)}$." + ("" if ask == "cos" else f" Тогда $\\operatorname{{tg}}\\alpha = \\frac{{\\sin\\alpha}}{{\\cos\\alpha}} = {tex(ans)}$."),
                 f"{qkz} ширекте косинус {'оң' if cs > 0 else 'теріс'}: $\\cos\\alpha = {tex(cos)}$." + ("" if ask == "cos" else f" Онда $\\operatorname{{tg}}\\alpha = \\frac{{\\sin\\alpha}}{{\\cos\\alpha}} = {tex(ans)}$.")),
            step("Главная ошибка — не учесть знак по четверти.", "Басты қате — ширек бойынша таңбаны ескермеу.", True),
        ],
        difficulty=2,
        verify=(f"{cs}*sqrt(1-({sin.numerator}/{sin.denominator})^2)" if ask == "cos" else f"({sin.numerator}/{sin.denominator})/({cs}*sqrt(1-({sin.numerator}/{sin.denominator})^2))"),
    )


def trig_deg_rad(r):
    deg = r.choice([15, 18, 20, 30, 36, 40, 45, 60, 72, 75, 90, 108, 120, 135, 150, 210, 225, 240, 270, 300, 315, 330])
    val = Fr(deg, 180)
    def piopt(v):
        if v.denominator == 1:
            return f"${'' if v.numerator == 1 else v.numerator}\\pi$"
        return f"$\\frac{{{'' if v.numerator == 1 else v.numerator}\\pi}}{{{v.denominator}}}$"
    w1, w2, w3 = Fr(deg, 360), Fr(deg, 90), Fr(180, deg)
    if len({val, w1, w2, w3}) < 4:
        raise Skip()
    return single(
        prompt=T(f"Переведите ${deg}^{{\\circ}}$ в радианы.", f"${deg}^{{\\circ}}$-ты радианға айналдырыңыз."),
        correct=piopt(val),
        wrongs=[(piopt(w1), "formula"), (piopt(w2), "formula"), (piopt(w3), "calc")],
        steps=[
            step("$180^{\\circ} = \\pi$, поэтому умножаем градусы на $\\frac{\\pi}{180}$.", "$180^{\\circ} = \\pi$, сондықтан градусты $\\frac{\\pi}{180}$-ге көбейтеміз."),
            step(f"${deg} \\cdot \\frac{{\\pi}}{{180}} = {piopt(val)[1:-1]}$.", f"${deg} \\cdot \\frac{{\\pi}}{{180}} = {piopt(val)[1:-1]}$."),
            step("Ошибка: делить на 360 (полный оборот — это $2\\pi$, а не $\\pi$).", "Қате: 360-қа бөлу (толық айналым — $\\pi$ емес, $2\\pi$).", True),
        ],
        difficulty=1,
        verify=f"{deg}*pi/180",
    )


def trig_double(r):
    a, b, c = r.choice(TRIPLES[:4])
    if r.random() < 0.5:
        a, b = b, a
    sin, cos = Fr(a, c), Fr(b, c)
    ask = r.choice(["sin2", "cos2"])
    ans = 2 * sin * cos if ask == "sin2" else cos * cos - sin * sin
    w1 = 2 * sin if ask == "sin2" else 1 - 2 * cos * cos
    w2 = sin * cos if ask == "sin2" else sin * sin - cos * cos
    w3 = -ans
    if len({ans, w1, w2, w3}) < 4:
        raise Skip()
    lbl = "$\\sin 2\\alpha$" if ask == "sin2" else "$\\cos 2\\alpha$"
    form = "\\sin 2\\alpha = 2\\sin\\alpha\\cos\\alpha" if ask == "sin2" else "\\cos 2\\alpha = \\cos^{2}\\alpha - \\sin^{2}\\alpha"
    return single(
        prompt=T(f"$\\sin\\alpha = {tex(sin)}$, $0 < \\alpha < \\frac{{\\pi}}{{2}}$. Найдите {lbl}.", f"$\\sin\\alpha = {tex(sin)}$, $0 < \\alpha < \\frac{{\\pi}}{{2}}$. {lbl} табыңыз."),
        correct=opt(ans),
        wrongs=[(opt(w1), "formula"), (opt(w2), "formula"), (opt(w3), "sign")],
        steps=[
            step(f"Угол I четверти, $\\cos\\alpha = \\sqrt{{1 - {tex(sin*sin)}}} = {tex(cos)}$.", f"I ширектің бұрышы, $\\cos\\alpha = \\sqrt{{1 - {tex(sin*sin)}}} = {tex(cos)}$."),
            step(f"${form} = {tex(ans)}$.", f"${form} = {tex(ans)}$."),
            step("Ошибка: считать, что $\\sin 2\\alpha = 2\\sin\\alpha$.", "Қате: $\\sin 2\\alpha = 2\\sin\\alpha$ деп есептеу.", True),
        ],
        difficulty=3,
        verify=(f"2*({a}/{c})*sqrt(1-({a}/{c})^2)" if ask == "sin2" else f"1-2*({a}/{c})^2"),
    )


def trig_match(r):
    items = [("\\sin 30^{\\circ}", sp.Rational(1, 2), "sin(pi/6)"), ("\\cos 60^{\\circ}", sp.Rational(1, 2), "cos(pi/3)"),
             ("\\operatorname{tg} 45^{\\circ}", sp.Integer(1), "tan(pi/4)"), ("\\cos 0^{\\circ}", sp.Integer(1), "cos(0)"),
             ("\\sin 90^{\\circ}", sp.Integer(1), "sin(pi/2)"), ("\\cos 180^{\\circ}", sp.Integer(-1), "cos(pi)"),
             ("\\sin 270^{\\circ}", sp.Integer(-1), "sin(3*pi/2)"), ("\\cos 90^{\\circ}", sp.Integer(0), "cos(pi/2)"),
             ("\\sin 60^{\\circ}", sp.sqrt(3) / 2, "sin(pi/3)"), ("\\cos 45^{\\circ}", sp.sqrt(2) / 2, "cos(pi/4)"),
             ("\\operatorname{tg} 60^{\\circ}", sp.sqrt(3), "tan(pi/3)")]
    x, y = r.sample(items, 2)
    if x[1] == y[1]:
        raise Skip()
    pool = [sp.Integer(0), sp.Integer(1), sp.Integer(-1), sp.Rational(1, 2), sp.sqrt(3) / 2, sp.sqrt(2) / 2, sp.sqrt(3), sp.sqrt(3) / 3, sp.Rational(-1, 2)]
    d = [v for v in pool if v not in (x[1], y[1])]
    r.shuffle(d)
    return matching(
        prompt=T("Установите соответствие: выражение → значение.", "Сәйкестікті орнатыңыз: өрнек → мән."),
        pairs=[(f"${x[0]}$", spopt(x[1])), (f"${y[0]}$", spopt(y[1]))],
        distractors=[spopt(v) for v in d[:3]],
        steps=[
            step(f"${x[0]} = {sptex(x[1])}$ (табличное значение).", f"${x[0]} = {sptex(x[1])}$ (кестелік мән)."),
            step(f"${y[0]} = {sptex(y[1])}$.", f"${y[0]} = {sptex(y[1])}$."),
            step("Удобно проверять по единичной окружности: косинус — абсцисса точки, синус — ордината. Частая ошибка — перепутать их.", "Бірлік шеңбер арқылы тексерген ыңғайлы: косинус — нүктенің абсциссасы, синус — ординатасы. Жиі қате — оларды шатастыру.", True),
        ],
        difficulty=1,
        verify_pairs=[(f"${x[0]}$", x[2]), (f"${y[0]}$", y[2])],
    )


# ---------- алгебраические выражения ----------

def alg_square_diff(r):
    p, q = nz(r, 1, 6), r.randint(1, 9)
    val = 4 * p * q
    return single(
        prompt=T(f"Найдите значение выражения $(x + {p})^{{2}} - (x - {p})^{{2}}$ при $x = {q}$.", f"$x = {q}$ болғанда $(x + {p})^{{2}} - (x - {p})^{{2}}$ өрнегінің мәнін табыңыз."),
        correct=plain(val),
        wrongs=[(plain(2 * p * q), "formula"), ("0", "formula"), (plain(4 * p * p) if 4 * p * p != val else plain(val + 4), "calc")],
        steps=[
            step(f"Раскроем скобки: $(x^{{2}} + {2*p}x + {p*p}) - (x^{{2}} - {2*p}x + {p*p}) = {4*p}x$.", f"Жақшаларды ашамыз: $(x^{{2}} + {2*p}x + {p*p}) - (x^{{2}} - {2*p}x + {p*p}) = {4*p}x$."),
            step(f"При $x = {q}$: ${4*p} \\cdot {q} = {val}$.", f"$x = {q}$ болғанда: ${4*p} \\cdot {q} = {val}$."),
            step("Ошибка: решить, что квадраты «сокращаются» полностью и ответ 0.", "Қате: квадраттар толық «қысқарады», жауабы 0 деп ойлау.", True),
        ],
        difficulty=1,
        verify=f"({q}+{p})^2-({q}-{p})^2",
    )


def alg_factor(r):
    k = r.randint(2, 12)
    a = r.choice([1, 1, 4, 9])
    sa = int(math.isqrt(a))
    X = "x" if a == 1 else f"{sa}x"
    lhs = f"{'' if a == 1 else a}x^{{2}} - {k*k}"
    return single(
        prompt=T(f"Разложите на множители: ${lhs}$.", f"Көбейткіштерге жіктеңіз: ${lhs}$."),
        correct=f"$({X} - {k})({X} + {k})$",
        wrongs=[(f"$({X} - {k})^{{2}}$", "formula"), (f"$({k} - {X})({k} + {X})$", "sign"), (f"$({X} - {k*k})({X} + 1)$" if k > 1 else f"$({X}+1)^{{2}}$", "calc")],
        steps=[
            step(f"Формула разности квадратов: $u^{{2}} - v^{{2}} = (u - v)(u + v)$, здесь $u = {X}$, $v = {k}$.", f"Квадраттар айырмасының формуласы: $u^{{2}} - v^{{2}} = (u - v)(u + v)$, мұнда $u = {X}$, $v = {k}$."),
            step(f"${lhs} = ({X} - {k})({X} + {k})$.", f"${lhs} = ({X} - {k})({X} + {k})$."),
            step(f"Ловушка: $({k} - {X})({k} + {X}) = {k*k} - {'' if a == 1 else a}x^{{2}}$ — у него противоположный знак.", f"Тұзақ: $({k} - {X})({k} + {X}) = {k*k} - {'' if a == 1 else a}x^{{2}}$ — таңбасы қарама-қарсы.", True),
        ],
        difficulty=1,
    )


def alg_sum_squares(r):
    s, p = nz(r, -9, 9), nz(r, -12, 12)
    val = s * s - 2 * p
    return single(
        prompt=T(f"Известно, что $a + b = {s}$ и $ab = {p}$. Найдите $a^{{2}} + b^{{2}}$.", f"$a + b = {s}$ және $ab = {p}$. $a^{{2}} + b^{{2}}$ табыңыз."),
        correct=plain(val),
        wrongs=[(plain(s * s + 2 * p), "sign"), (plain(s * s - p), "formula"), (plain(s * s), "calc")],
        steps=[
            step("$(a + b)^{2} = a^{2} + 2ab + b^{2}$, значит $a^{2} + b^{2} = (a + b)^{2} - 2ab$.", "$(a + b)^{2} = a^{2} + 2ab + b^{2}$, демек $a^{2} + b^{2} = (a + b)^{2} - 2ab$."),
            step(f"$({s})^{{2}} - 2 \\cdot ({p}) = {s*s} {'-' if p > 0 else '+'} {abs(2*p)} = {val}$.", f"$({s})^{{2}} - 2 \\cdot ({p}) = {s*s} {'-' if p > 0 else '+'} {abs(2*p)} = {val}$."),
            step("Ошибка: при отрицательном $ab$ потерять знак (минус на минус даёт плюс)." if p < 0 else "Ошибка: прибавить $2ab$ вместо вычитания.",
                 "Қате: $ab$ теріс болғанда таңбаны жоғалту (минус пен минус — плюс)." if p < 0 else "Қате: $2ab$-ні азайтудың орнына қосу.", True),
        ],
        difficulty=2,
        verify=f"({s})^2-2*({p})",
    )


def alg_reciprocal(r):
    k = nz(r, -6, 6)
    val = k * k + 2
    return single(
        prompt=T(f"Известно, что $a - \\frac{{1}}{{a}} = {k}$. Найдите $a^{{2}} + \\frac{{1}}{{a^{{2}}}}$.", f"$a - \\frac{{1}}{{a}} = {k}$ екені белгілі. $a^{{2}} + \\frac{{1}}{{a^{{2}}}}$ табыңыз."),
        correct=plain(val),
        wrongs=[(plain(k * k - 2), "sign"), (plain(k * k), "formula"), (plain(2 * k + 2) if 2 * k + 2 != val else plain(val + 1), "calc")],
        steps=[
            step("Возведём в квадрат: $\\left(a - \\frac{1}{a}\\right)^{2} = a^{2} - 2 + \\frac{1}{a^{2}}$.", "Квадраттаймыз: $\\left(a - \\frac{1}{a}\\right)^{2} = a^{2} - 2 + \\frac{1}{a^{2}}$."),
            step(f"Значит $a^{{2}} + \\frac{{1}}{{a^{{2}}}} = {k*k} + 2 = {val}$.", f"Демек $a^{{2}} + \\frac{{1}}{{a^{{2}}}} = {k*k} + 2 = {val}$."),
            step("Ошибка: удвоенное произведение $2 \\cdot a \\cdot \\frac{1}{a} = 2$ взять со знаком «+».", "Қате: екі еселенген көбейтіндіні $2 \\cdot a \\cdot \\frac{1}{a} = 2$ «+» таңбасымен алу.", True),
        ],
        difficulty=3,
        verify=f"({k})^2+2",
    )


def alg_reduce(r):
    k = r.randint(1, 9)
    v = r.choice([x for x in range(-9, 10) if x not in (0, -k, k)])
    # (x^2 - k^2)/(x^2 + kx) = (x - k)/x
    val = Fr(v - k, v)
    return single(
        prompt=T(f"Сократите дробь $\\frac{{x^{{2}} - {k*k}}}{{x^{{2}} + {k if k != 1 else ''}x}}$ и найдите её значение при $x = {v}$.", f"$\\frac{{x^{{2}} - {k*k}}}{{x^{{2}} + {k if k != 1 else ''}x}}$ бөлшегін қысқартып, $x = {v}$ болғандағы мәнін табыңыз."),
        correct=opt(val),
        wrongs=[(opt(Fr(v + k, v)), "sign"), (opt(Fr(v - k, 1)), "formula"), (opt(Fr(v * v - k * k, v * v)), "calc")],
        steps=[
            step(f"Числитель: $x^{{2}} - {k*k} = (x - {k})(x + {k})$; знаменатель: $x(x + {k})$.", f"Алымы: $x^{{2}} - {k*k} = (x - {k})(x + {k})$; бөлімі: $x(x + {k})$."),
            step(f"Сокращаем $(x + {k})$: $\\frac{{x - {k}}}{{x}}$. При $x = {v}$: ${tex(val)}$.", f"$(x + {k})$-ні қысқартамыз: $\\frac{{x - {k}}}{{x}}$. $x = {v}$ болғанда: ${tex(val)}$."),
            step("Ошибка: сокращать слагаемые ($x^{2}$ с $x^{2}$), а не множители.", "Қате: көбейткіштерді емес, қосылғыштарды ($x^{2}$ мен $x^{2}$) қысқарту.", True),
        ],
        difficulty=2,
        verify=f"(({v})^2-{k*k})/(({v})^2+{k}*({v}))",
    )


TEMPLATES = {
    "radicals": [(rad_simplify, 8), (rad_product, 8), (rad_conj, 8), (rad_rationalize, 7), (rad_fractions, 8), (rad_abs, 6)],
    "powers": [(pow_rules, 9), (pow_negative, 8), (pow_fractional, 9), (pow_factor, 8), (pow_match, 6)],
    "trig-basics": [(trig_values, 9), (trig_from_sin, 10), (trig_deg_rad, 8), (trig_double, 8), (trig_match, 6)],
    "alg-transform": [(alg_square_diff, 8), (alg_factor, 8), (alg_sum_squares, 9), (alg_reciprocal, 8), (alg_reduce, 9)],
}
