"""Генератор банка задач: content/questions/math-bank.json и literacy-bank.json.

Запуск из корня проекта:
    python3 -m pip install sympy
    python3 scripts/generators/gen_bank.py
Потом: npm run content:check && npm run verify:answers && npm run db:seed

Каждая задача строится из параметров: верный ответ вычисляется, неверные варианты — смоделированные
типичные ошибки с типом ловушки (trap), разбор по шагам, поле verify для пересчёта ответа скриптом.
Неравенства дополнительно перепроверяются sympy при генерации. Все задачи — status: draft.
Генерация детерминирована (фиксированные seed), повторный запуск даёт те же файлы.
"""
import collections
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)

from core import run_template  # noqa: E402
import p_numbers, p_algebra, p_geometry, lit  # noqa: E402
from p_context import build_contexts  # noqa: E402

QDIR = os.path.join(ROOT, "content", "questions")


def gen(mod):
    out = []
    for topic, tpls in mod.TEMPLATES.items():
        for fn, n in tpls:
            qs = run_template(fn, topic, fn.__name__.replace("_", "-"), n, seed=sum(map(ord, fn.__name__)))
            if len(qs) < n:
                print(f"  ! {fn.__name__}: {len(qs)} из {n}")
            out += qs
    return out


def write(base, outname, questions, contexts):
    b = json.load(open(os.path.join(QDIR, base), encoding="utf-8"))
    data = {"subject": b["subject"], "topics": b["topics"], "contexts": contexts, "questions": questions}
    with open(os.path.join(QDIR, outname), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")
    c = collections.Counter(q["topic"] for q in questions)
    print(f"{outname}: {len(questions)} задач, {len(contexts)} контекстных групп; по темам: {dict(c)}")


if __name__ == "__main__":
    math_q = gen(p_numbers) + gen(p_algebra) + gen(p_geometry)
    ctx, ctx_q = build_contexts()
    write("math.json", "math-bank.json", math_q + ctx_q, ctx)
    write("literacy.json", "literacy-bank.json", gen(lit), [])
