"""Документ для учителя: docs/teacher-review.md (на печать).

Запуск из корня проекта (нужны Python 3.12+ и sympy, как для gen_bank.py):
    python3 scripts/generators/teacher_doc.py

Состав:
  1. Инструкция: что проверить, куда писать замечания, как поправить шаблон.
  2. По одному примеру на каждый шаблон генератора (профиль, грамотность, группы по контексту).
  3. Все задания content/questions/math.json без поля verify (их ответ не пересчитывает код).

Примеры берутся теми же функциями, что gen_bank.py, с теми же seed: пример = первое задание шаблона в банке.
Задания из JSON-файлов не генерируются: их правят в JSON напрямую.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)

from core import run_template  # noqa: E402
import p_numbers, p_algebra, p_geometry, lit  # noqa: E402
from p_context import build_contexts, CTX  # noqa: E402

QDIR = os.path.join(ROOT, "content", "questions")
OUT = os.path.join(ROOT, "docs", "teacher-review.md")
LEVEL = {1: "A (базовый)", 2: "B (средний)", 3: "C (высокий)"}
TRAP = {"sign": "Знак", "odz": "ОДЗ", "formula": "Формула", "calc": "Вычисление", "condition": "Условие"}
TOPIC_RU = {}


def load_json(name):
    return json.load(open(os.path.join(QDIR, name), encoding="utf-8"))


def fmt_text(t):
    return t["ru"] if isinstance(t, dict) else str(t)


def card(q, number, title):
    """Карточка одной задачи: условие ru/kz, варианты с отметкой верного и ловушкой, разбор, id."""
    out = [f"### {number}. {title}", ""]
    out.append(f"**id:** `{q['id']}` · **тема:** {TOPIC_RU.get(q['topic'], q['topic'])} · **уровень:** {LEVEL.get(q.get('difficulty'), '—')}")
    out.append("")
    if q.get("stimulusRu"):
        out += [f"**Общее условие (ru):** {q['stimulusRu']}", "", f"**Общее условие (kz):** {q['stimulusKz']}", ""]
    out += [f"**Условие (ru):** {q['prompt']['ru']}", "", f"**Условие (kz):** {q['prompt']['kz']}", ""]
    if q["type"] == "matching":
        out.append("Соответствие: каждой левой части — правая. Лишние правые части не используются.")
        out.append("")
        out.append("| Левая часть (ru) | Правая часть (ru) |")
        out.append("|---|---|")
        rights = [p["right"]["ru"] for p in q["pairs"]] + [fmt_text(d) for d in q.get("distractors", [])]
        for i, p in enumerate(q["pairs"]):
            out.append(f"| {i + 1}) {p['left']['ru']} | {p['right']['ru']} |")
        out.append("")
        out.append("Правые части (в банке): " + "; ".join(f"«{x}»" for x in rights))
        out.append("")
        out.append("Верные пары: " + "; ".join(f"{i + 1} → {p['right']['ru']}" for i, p in enumerate(q["pairs"])))
        out.append("")
    else:
        out.append("Варианты (✔ — верный по банку; для неверных указан тип ловушки):")
        out.append("")
        for i, o in enumerate(q["options"]):
            letter = "ABCDEF"[i]
            mark = "✔" if o.get("correct") else "✗"
            tail = "" if o.get("correct") else f" — ловушка: {TRAP.get(o.get('trap'), '—')}"
            out.append(f"- {letter}) {mark} {o['ru']}{tail}")
        out.append("")
    if q.get("steps"):
        out.append("Разбор по шагам (ru / kz):")
        out.append("")
        for i, s in enumerate(q["steps"], 1):
            warn = " ⚠ типичная ошибка" if s.get("mistake") else ""
            out.append(f"{i}. {s['ru']}{warn}")
            out.append(f"   *kz:* {s['kz']}")
        out.append("")
    else:
        # задания ручного набора без пошагового разбора: объяснение — единственное решение
        out.append(f"Решение (ru): {q['explanation']['ru']}")
        out.append("")
        out.append(f"Решение (kz): {q['explanation'].get('kz', '—')}")
        out.append("")
    if q.get("verify"):
        out.append("*Ответ пересчитан кодом (verify).*")
    else:
        out.append("*Без автоматической проверки: ответ проверяет учитель.*")
    out.append("")
    out.append("Замечание: ______________________________________________________________")
    out.append("")
    return "\n".join(out)


INSTRUCTION = """# Проверка банка задач: памятка учителя

Документ для печати. Собран из `scripts/generators/teacher_doc.py` и файлов `content/questions/`. Не редактируйте его вручную: он перегенерируется.

## Что проверить в каждой задаче

1. **Верность ответа.** Решите задачу сами и сравните с вариантом, отмеченным ✔. Если ответ не совпадает или верных вариантов несколько — замечание.
2. **Формулировка.** Условие однозначно, данных достаточно и нет лишних, числа и единицы реалистичны. Если формулировку можно понять двояко — замечание.
3. **Уровень A / B / C.** A — базовый, B — средний, C — высокий. Если уровень не соответствует сложности задачи, укажите правильный.
4. **Казахский текст.** Смысл казахского условия совпадает с русским, все числа, единицы и варианты переданы верно.
5. **Ловушки.** Тип неверного варианта (Знак, ОДЗ, Формула, Вычисление, Условие) соответствует ошибке, которую он моделирует. Ученик видит эти типы как «частые ошибки», поэтому неточный тип вводит его в заблуждение.

## Куда писать замечания

Укажите **id** задачи (строка «id» в карточке, например `g-rad-simplify-01`), номер пункта проверки (1–5) и текст замечания. Замечания по карточке можно писать в строке «Замечание» под ней.

Контакт для замечаний: **@redflagnumbertwo**.

## Как исправить шаблон и перегенерировать

Задачи шаблонов (`g-…` в id) создаются генератором. Правка JSON для них не сохранится, поэтому правьте шаблон.

1. По id найдите шаблон: `g-rad-simplify-01` — шаблон `rad_simplify` (префикс без `g-` и номера, дефисы заменены на подчёркивания). Группы по контексту — `g-ctx-<имя>-N`, шаблоны в `scripts/generators/p_context.py`.
2. Исправьте функцию шаблона в `scripts/generators/` (`p_numbers.py`, `p_algebra.py`, `p_geometry.py`, `lit.py`, `p_context.py`).
3. Перегенерируйте банк и документы из корня проекта:

```
python3 scripts/generators/gen_bank.py
python3 scripts/generators/teacher_doc.py
npm run content:check && npm run verify:answers && npm run docs:review
```

Для запуска нужен Python 3.12+ и `sympy`. Если системный pip сломан: `python3 -m venv .venv-gen && .venv-gen/bin/pip install sympy && .venv-gen/bin/python scripts/generators/gen_bank.py`.

4. Проверьте `git diff content/questions` и только потом коммитьте.

Задачи без `g-` (файл `math.json` и `literacy.json`) генератором не создаются. Их правят в JSON напрямую, затем запускают `npm run content:check` и `python3 scripts/generators/teacher_doc.py`.

---
"""


def main():
    global TOPIC_RU
    math_json = load_json("math.json")
    lit_json = load_json("literacy.json")
    for t in math_json["topics"] + lit_json["topics"]:
        TOPIC_RU[t["id"]] = t["nameRu"]

    parts = [INSTRUCTION]

    # 1. По одному примеру на каждый шаблон генератора
    parts.append("## 1. Примеры по шаблонам генератора\n")
    parts.append("Для каждого шаблона показано первое задание, которое он создаёт в банке. Номер шаблона — в скобках.\n")
    n = 0
    for mod in (p_numbers, p_algebra, p_geometry, lit):
        for topic, tpls in mod.TEMPLATES.items():
            for fn, _count in tpls:
                n += 1
                ex = run_template(fn, topic, fn.__name__.replace("_", "-"), 1, seed=sum(map(ord, fn.__name__)))
                title = f"Шаблон `{fn.__name__}` ({TOPIC_RU.get(topic, topic)})"
                if not ex:
                    parts.append(f"### {n}. {title}\n\nШаблон не выдал ни одного задания (проверьте параметры).\n")
                    continue
                parts.append(card(ex[0], n, title))

    # Контекстные группы: по одному заданию из первой группы каждого вида
    ctx, ctx_q = build_contexts()
    stim = {c["id"]: c for c in ctx}
    for _fn, name, _k in CTX:
        first = next((q for q in ctx_q if q["id"].startswith(f"g-ctx-{name}-1-")), None)
        if first is None:
            continue
        n += 1
        q = dict(first)
        q["stimulusRu"] = stim[first["contextId"]]["stimulusRu"]
        q["stimulusKz"] = stim[first["contextId"]]["stimulusKz"]
        parts.append(card(q, n, f"Группа по контексту `{name}` (общее условие + 5 заданий, показано одно)"))

    # 2. Все задания math.json без verify
    no_verify = [q for q in math_json["questions"] if not q.get("verify")]
    parts.append(f"## 2. Задания профиля из `math.json` без автоматической проверки ({len(no_verify)})\n")
    parts.append("Ответ этих заданий пересчитывает учитель. Здесь собраны все задания ручного набора без поля `verify`.\n")
    for i, q in enumerate(no_verify, 1):
        parts.append(card(q, i, f"Задание {i}"))

    # Грамотность: в literacy.json все задания с verify
    lit_no_verify = [q for q in lit_json["questions"] if not q.get("verify")]
    parts.append("## 3. Грамотность из `literacy.json` без автоматической проверки")
    parts.append(f"\nВ ручном наборе грамотности без `verify`: {len(lit_no_verify)}. Задания генератора без `verify` (в `literacy-bank.json`) — в `docs/manual-review.md`, раздел 1.\n")

    with open(OUT, "w", encoding="utf-8") as f:
        f.write("\n".join(parts))
    print(f"docs/teacher-review.md: шаблонов {n}, без verify из math.json {len(no_verify)}, из literacy.json {len(lit_no_verify)}")


if __name__ == "__main__":
    main()
