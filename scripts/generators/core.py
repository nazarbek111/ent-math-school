"""Ядро генератора банка задач ENT Math AI.

Каждый шаблон — функция f(r) от генератора случайных чисел, которая возвращает словарь задачи.
Ответ всегда вычисляется по построению (из параметров), неверные варианты — это смоделированные
типичные ошибки с типом ловушки. Дополнительно ответы перепроверяются sympy (см. checks в шаблонах).
"""
import hashlib
import random
from fractions import Fraction as Fr

MINUS = "−"
SOURCE = {"title": "Сгенерировано по шаблону команды ENT Math AI по спецификации НЦТ 2026; ответ вычислен по построению и проверен"}
REVIEW = "Сгенерировано шаблоном: ответ вычислен и перепроверен кодом. Проверить формулировку и казахский текст (учитель, переводчик)."


class Skip(Exception):
    """Параметры не подошли (совпали варианты и т. п.) — шаблон попробует другие."""


# ---------- числа ----------

def F(x):
    return x if isinstance(x, Fr) else Fr(x)


def plain(v):
    """Число для текста вне формулы: −12, 2,5, 3/4."""
    v = F(v)
    s = MINUS if v < 0 else ""
    a = abs(v)
    if a.denominator == 1:
        return s + str(a.numerator)
    dd = a.denominator
    while dd % 2 == 0:
        dd //= 2
    while dd % 5 == 0:
        dd //= 5
    if dd == 1:
        d = float(a)
        t = f"{d:.6f}".rstrip("0").rstrip(".")
        if "." not in t or len(t.split(".")[1]) <= 3:
            return s + t.replace(".", ",")
    return f"{s}{a.numerator}/{a.denominator}"


def tex(v):
    """Число внутри $…$."""
    v = F(v)
    s = "-" if v < 0 else ""
    a = abs(v)
    if a.denominator == 1:
        return s + str(a.numerator)
    return f"{s}\\frac{{{a.numerator}}}{{{a.denominator}}}"


def opt(v):
    """Вариант ответа для числа: целые и десятичные — текстом, обычные дроби — формулой."""
    v = F(v)
    dd = v.denominator
    while dd % 2 == 0:
        dd //= 2
    while dd % 5 == 0:
        dd //= 5
    if dd == 1 and "/" not in plain(v):
        return plain(v)
    return f"${tex(v)}$"


def ex(v):
    """Число в выражении verify."""
    v = F(v)
    if v.denominator == 1:
        return f"({v.numerator})" if v < 0 else str(v.numerator)
    return f"({v.numerator}/{v.denominator})"


def sgn(v, first=False):
    """Слагаемое со знаком для записи многочлена: + 3, − 5."""
    v = F(v)
    if first:
        return tex(v)
    if v == 0:
        return ""
    return f"+ {tex(v)}" if v >= 0 else f"- {tex(-v)}"


def poly(coefs, var="x"):
    """Многочлен по коэффициентам от старшего: [1, -3, 2] → x^{2} - 3x + 2."""
    n = len(coefs) - 1
    parts = []
    for i, c in enumerate(coefs):
        c = F(c)
        p = n - i
        if c == 0:
            continue
        mono = "" if p == 0 else (var if p == 1 else f"{var}^{{{p}}}")
        a = abs(c)
        coef = tex(a) if (a != 1 or p == 0) else ""
        body = coef + mono
        if not parts:
            parts.append(("-" if c < 0 else "") + body)
        else:
            parts.append(("- " if c < 0 else "+ ") + body)
    return " ".join(parts) if parts else "0"


def nz(r, lo, hi):
    while True:
        v = r.randint(lo, hi)
        if v != 0:
            return v


# ---------- сборка задачи ----------

def T(ru, kz=None):
    return {"ru": ru, "kz": kz if kz is not None else ru}


def step(ru, kz, mistake=False):
    s = {"ru": ru, "kz": kz}
    if mistake:
        s["mistake"] = True
    return s


def _value(text):
    """Числовое значение текста варианта (√, π, дроби) для проверки различимости; None — не число."""
    import re
    import sympy as sp
    s = text.replace("$", "").replace(MINUS, "-").replace(" ", "")
    if re.search(r"[;∪∞\[\]]|[a-z]{2,}(?<!sqrt)(?<!frac)(?<!pi)", s.replace("\\sqrt", "").replace("\\frac", "").replace("\\pi", "")):
        return None
    s = s.replace(",", ".")
    for _ in range(3):
        s = re.sub(r"\\frac\{([^{}]*)\}\{([^{}]*)\}", r"((\1)/(\2))", s)
    s = re.sub(r"\\sqrt\{([^{}]*)\}", r"sqrt(\1)", s).replace("\\pi", "pi").replace("√", "sqrt").replace("π", "pi")
    s = re.sub(r"sqrt(\d+)", r"sqrt(\1)", s)
    s = re.sub(r"(\d|\))(?=(sqrt|pi|\())", r"\1*", s).replace("^", "**").replace("{", "(").replace("}", ")")
    if not re.fullmatch(r"[0-9a-z+\-*/().]+", s):
        return None
    try:
        v = sp.nsimplify(sp.sympify(s))
        f = float(v)
        return round(f, 9)
    except Exception:
        return None


def single(*, prompt, correct, wrongs, steps, difficulty, verify=None, explanation=None, figure=None):
    """correct — текст (или T) верного варианта; wrongs — [(текст|T, trap)]."""
    c = correct if isinstance(correct, dict) else T(correct)
    opts = [{**c, "correct": True}]
    for w, trap in wrongs:
        w = w if isinstance(w, dict) else T(w)
        opts.append({**w, "trap": trap})
    texts = [o["ru"] for o in opts]
    if len(set(texts)) != len(texts):
        raise Skip("повтор варианта")
    vals = [_value(t) for t in texts]
    known = [v for v in vals if v is not None]
    if len(set(known)) != len(known):
        raise Skip("варианты с одинаковым значением")
    if len(opts) != 4:
        raise Skip(f"нужно 4 варианта, есть {len(opts)}")
    q = {"type": "single", "difficulty": difficulty, "prompt": prompt, "options": opts, "steps": steps}
    q["explanation"] = explanation or T(" ".join(s["ru"] for s in steps), " ".join(s["kz"] for s in steps))
    if verify:
        q["verify"] = {"expr": verify}
    if figure:
        q["figure"] = figure
    return q


def multiple(*, prompt, options, steps, difficulty, zero=None):
    """options — [(текст, correct:bool, trap|None)] ровно 6, верных 1–3."""
    opts = []
    for t, ok, trap in options:
        t = t if isinstance(t, dict) else T(t)
        o = {**t, "correct": ok}
        if not ok:
            o["trap"] = trap
        opts.append(o)
    texts = [o["ru"] for o in opts]
    if len(set(texts)) != 6 or len(opts) != 6:
        raise Skip("multiple: нужно 6 различных вариантов")
    n = sum(o["correct"] for o in opts)
    if not 1 <= n <= 3:
        raise Skip("multiple: 1–3 верных")
    q = {"type": "multiple", "difficulty": difficulty, "prompt": prompt, "options": opts, "steps": steps}
    q["explanation"] = T(" ".join(s["ru"] for s in steps), " ".join(s["kz"] for s in steps))
    if zero:
        q["verify"] = {"zero": zero}
    return q


def matching(*, prompt, pairs, distractors, steps, difficulty, verify_pairs=None):
    """pairs — [(left, right)] ровно 2; distractors — тексты правой колонки."""
    rights = [p[1] for p in pairs] + list(distractors)
    rights_ru = [r["ru"] if isinstance(r, dict) else r for r in rights]
    if len(set(rights_ru)) != len(rights_ru):
        raise Skip("matching: правые части повторяются")
    vals = [_value(t) for t in rights_ru]
    known = [v for v in vals if v is not None]
    if len(set(known)) != len(known):
        raise Skip("matching: одинаковые значения")
    q = {
        "type": "matching",
        "difficulty": difficulty,
        "prompt": prompt,
        "options": [],
        "pairs": [{"left": l if isinstance(l, dict) else T(l), "right": rr if isinstance(rr, dict) else T(rr)} for l, rr in pairs],
        "distractors": [d if isinstance(d, dict) else T(d) for d in distractors],
        "steps": steps,
    }
    q["explanation"] = T(" ".join(s["ru"] for s in steps), " ".join(s["kz"] for s in steps))
    if verify_pairs:
        q["verify"] = {"pairs": [{"left": l if isinstance(l, str) else l["ru"], "expr": e} for l, e in verify_pairs]}
    return q


def shuffle_options(q, key):
    if q["type"] == "matching":
        return q
    rnd = random.Random(int(hashlib.sha1(key.encode()).hexdigest()[:8], 16))
    rnd.shuffle(q["options"])
    return q


def run_template(fn, topic, prefix, count, seed, tries=400):
    """Генерирует count различных задач одного шаблона."""
    r = random.Random(seed)
    out, seen = [], set()
    for _ in range(tries):
        if len(out) >= count:
            break
        try:
            q = fn(r)
        except Skip:
            continue
        key = q["prompt"]["ru"] + "|" + (q.get("figure") or {}).get("ru", "") + "|" + "|".join(sorted(p["left"]["ru"] for p in q.get("pairs", [])))
        if key in seen:
            continue
        seen.add(key)
        qid = f"g-{prefix}-{len(out) + 1:02d}"
        q = {"id": qid, "topic": topic, **q}
        q["source"] = SOURCE
        q["reviewNote"] = REVIEW
        q["status"] = "draft"
        out.append(shuffle_options(q, qid))
    return out


def ru(n, one, few, many):
    """Согласование: 1 тетрадь, 2 тетради, 5 тетрадей."""
    n = abs(int(n))
    if n % 10 == 1 and n % 100 != 11:
        w = one
    elif 2 <= n % 10 <= 4 and not 12 <= n % 100 <= 14:
        w = few
    else:
        w = many
    return f"{n} {w}"
