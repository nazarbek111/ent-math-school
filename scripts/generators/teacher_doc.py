"""Документы для проверки: docs/teacher-review.md (учитель математики) и docs/translator-review.md (переводчик).

Запуск из корня проекта (нужны Python 3.12+ и sympy, как для gen_bank.py):
    python3 scripts/generators/teacher_doc.py
PDF из них делает npm run docs:teacher (scripts/teacher-pdf.ts).

Состав (одинаковый в обоих документах):
  1. По одному примеру на каждый шаблон генератора (профиль, грамотность, группы по контексту).
  2. Все задания content/questions/math.json без поля verify.
  3. Примечание о грамотности.

Учитель: только русский текст — условие, варианты с ✔ и ловушками, разбор, ответ.
Переводчик: таблица «id · место | русский | казахский | замечание» по каждой карточке, без проверки математики.
Примеры берутся теми же функциями, что gen_bank.py, с теми же seed: пример = первое задание шаблона в банке.
Задания из JSON-файлов не генерируются: их правят в JSON напрямую.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)

from core import run_template  # noqa: E402
import p_numbers, p_algebra, p_geometry, lit  # noqa: E402
from p_context import build_contexts, CTX  # noqa: E402

QDIR = os.path.join(ROOT, "content", "questions")
OUT_TEACHER = os.path.join(ROOT, "docs", "teacher-review.md")
OUT_TRANSLATOR = os.path.join(ROOT, "docs", "translator-review.md")
LEVEL = {1: "A (базовый)", 2: "B (средний)", 3: "C (высокий)"}
TRAP = {"sign": "Знак", "odz": "ОДЗ", "formula": "Формула", "calc": "Вычисление", "condition": "Условие"}
TOPIC_RU = {}
MATH_RE = re.compile(r"\$[^$\n]+\$")


def load_json(name):
    return json.load(open(os.path.join(QDIR, name), encoding="utf-8"))


def cell(text):
    """Текст в ячейку таблицы: переносы убираем, «|» экранируем вне формул (внутри $…$ он остаётся модулем)."""
    text = str(text).replace("\n", " ")
    out, pos = [], 0
    for m in MATH_RE.finditer(text):
        out.append(text[pos:m.start()].replace("|", "\\|"))
        out.append(m.group(0))
        pos = m.end()
    out.append(text[pos:].replace("|", "\\|"))
    return "".join(out)


def header(q, number, title):
    return [f"### {number}. {title}", ""]


def card_teacher(q, number, title):
    """Карточка для учителя математики: только русский текст."""
    out = header(q, number, title)
    out.append(f"**id:** `{q['id']}` · **тема:** {TOPIC_RU.get(q['topic'], q['topic'])} · **уровень:** {LEVEL.get(q.get('difficulty'), '—')}")
    out.append("")
    if q.get("stimulusRu"):
        out += [f"**Общее условие:** {q['stimulusRu']}", ""]
    out += [f"**Условие:** {q['prompt']['ru']}", ""]
    if q["type"] == "matching":
        out.append("Соответствие: каждой левой части — правая. Лишние правые части не используются.")
        out.append("")
        out.append("| Левая часть | Правая часть |")
        out.append("|---|---|")
        for i, p in enumerate(q["pairs"]):
            out.append(f"| {i + 1}) {cell(p['left']['ru'])} | {cell(p['right']['ru'])} |")
        out.append("")
        rights = [p["right"]["ru"] for p in q["pairs"]] + [d["ru"] if isinstance(d, dict) else str(d) for d in q.get("distractors", [])]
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
        out.append("Разбор по шагам:")
        out.append("")
        for i, s in enumerate(q["steps"], 1):
            warn = " ⚠ типичная ошибка" if s.get("mistake") else ""
            out.append(f"{i}. {s['ru']}{warn}")
        out.append("")
    else:
        # задания ручного набора без пошагового разбора: объяснение — единственное решение
        out.append(f"**Решение:** {q['explanation']['ru']}")
        out.append("")
    out.append("*Ответ пересчитан кодом (verify).*" if q.get("verify") else "*Без автоматической проверки: ответ проверяет учитель.*")
    out.append("")
    out.append("Замечание: ______________________________________________________________")
    out.append("")
    return "\n".join(out)


def rows_translator(q):
    """Строки таблицы переводчика: (место, русский, казахский). Без пометок верности."""
    rid = q["id"]
    rows = []
    if q.get("stimulusRu"):
        rows.append(("общее условие", q["stimulusRu"], q["stimulusKz"]))
    rows.append(("условие", q["prompt"]["ru"], q["prompt"]["kz"]))
    if q["type"] == "matching":
        for i, p in enumerate(q["pairs"], 1):
            rows.append((f"левая часть {i}", p["left"]["ru"], p["left"]["kz"]))
            rows.append((f"правая часть {i}", p["right"]["ru"], p["right"]["kz"]))
        for i, d in enumerate(q.get("distractors", []), 1):
            if isinstance(d, dict):
                rows.append((f"лишняя правая часть {i}", d["ru"], d["kz"]))
            else:
                rows.append((f"лишняя правая часть {i}", str(d), str(d)))
    else:
        for i, o in enumerate(q["options"]):
            rows.append((f"вариант {'ABCDEF'[i]}", o["ru"], o["kz"]))
    if q.get("steps"):
        for i, s in enumerate(q["steps"], 1):
            place = f"шаг {i}" + (" (типичная ошибка)" if s.get("mistake") else "")
            rows.append((place, s["ru"], s["kz"]))
    else:
        rows.append(("решение", q["explanation"]["ru"], q["explanation"].get("kz", "")))
    return rid, rows


def card_translator(q, number, title):
    """Карточка для переводчика: таблица id · место | русский | казахский | замечание."""
    out = header(q, number, title)
    rid, rows = rows_translator(q)
    # строки, где русский и казахский совпадают (числа, формулы без слов), переводить нечего — не выводим
    rows = [r for r in rows if r[1].strip() != r[2].strip()]
    if not rows:
        out.append(f"`{rid}`: все строки совпадают (числа и формулы без слов), переводить нечего.")
        out.append("")
        return "\n".join(out)
    out.append("| id · место | Русский | Казахский | Замечание |")
    out.append("|---|---|---|---|")
    for place, ru, kz in rows:
        out.append(f"| `{rid}` · {cell(place)} | {cell(ru)} | {cell(kz)} |  |")
    out.append("")
    return "\n".join(out)


INSTRUCTION_TEACHER = """# Проверка банка задач: памятка учителя математики

Документ для печати. Собран из `scripts/generators/teacher_doc.py` и файлов `content/questions/`. Не редактируйте его вручную: он перегенерируется.

## Что проверить в каждой задаче

1. **Верность ответа.** Решите задачу сами и сравните с вариантом, отмеченным ✔. Если ответ не совпадает или верных вариантов несколько — замечание.
2. **Формулировка.** Условие однозначно, данных достаточно и нет лишних, числа и единицы реалистичны. Если формулировку можно понять двояко — замечание.
3. **Уровень A / B / C.** A — базовый, B — средний, C — высокий. Если уровень не соответствует сложности задачи, укажите правильный.
4. **Ловушки.** Тип неверного варианта (Знак, ОДЗ, Формула, Вычисление, Условие) соответствует ошибке, которую он моделирует. Ученик видит эти типы как «частые ошибки», поэтому неточный тип вводит его в заблуждение.
5. **Разбор.** Шаги ведут к ответу, шаг с пометкой «типичная ошибка» действительно такая.

Казахский текст проверяет переводчик, отдельный документ: `docs/translator-review.pdf`.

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
npm run content:check && npm run verify:answers && npm run docs:review && npm run docs:teacher
```

Для запуска нужен Python 3.12+ и `sympy`. Если системный pip сломан: `python3 -m venv .venv-gen && .venv-gen/bin/pip install sympy && .venv-gen/bin/python scripts/generators/gen_bank.py`.

4. Проверьте `git diff content/questions` и только потом коммитьте.

Задачи без `g-` (файл `math.json` и `literacy.json`) генератором не создаются. Их правят в JSON напрямую, затем запускают `npm run content:check` и `python3 scripts/generators/teacher_doc.py`.

---
"""

INSTRUCTION_TRANSLATOR = """# Проверка казахского текста: памятка переводчика

Документ для печати. Собран из `scripts/generators/teacher_doc.py` и файлов `content/questions/`. Не редактируйте его вручную: он перегенерируется.

## Что проверить

Каждая строка таблицы: русский текст слева, казахский справа.

1. **Смысл.** Казахский текст передаёт тот же смысл, что русский. Ни одно условие, вариант или шаг не потеряны и не добавлены.
2. **Числа и единицы.** Все числа, знаки, единицы (м, ₸, ГБ и т. д.) и формулы в казахском тексте совпадают с русским.
3. **Варианты ответа.** Текстовые варианты переведены так же, как в условии: одно и то же понятие — одним словом.
4. **Терминология.** Математические термины — как в школьном учебнике казахского языка.
5. **Естественность.** Текст читается как написанный по-казахски, а не как дословный перевод.

Математику (правильность ответа и разбора) переводчик не проверяет: это работа учителя математики, документ `docs/teacher-review.pdf`.

## Куда писать замечания

В колонку «Замечание» той строки, где найдена проблема. Указывайте **id** задачи (в первой колонке, например `g-rad-simplify-01`) и место (условие, вариант, шаг). Контакт для замечаний: **@redflagnumbertwo**.

---
"""

NOTE_LITERACY = (
    "В ручном наборе грамотности все задания с полем `verify`. "
    "Задания генератора без `verify` (в `literacy-bank.json`) — в `docs/manual-review.md`, раздел 1."
)


def collect():
    """Все карточки в одном порядке: (раздел, номер, заголовок, задание). Для обоих документов."""
    math_json = load_json("math.json")
    lit_json = load_json("literacy.json")
    for t in math_json["topics"] + lit_json["topics"]:
        TOPIC_RU[t["id"]] = t["nameRu"]

    sections = []
    items = []
    n = 0
    for mod in (p_numbers, p_algebra, p_geometry, lit):
        for topic, tpls in mod.TEMPLATES.items():
            for fn, _count in tpls:
                n += 1
                ex = run_template(fn, topic, fn.__name__.replace("_", "-"), 1, seed=sum(map(ord, fn.__name__)))
                title = f"Шаблон `{fn.__name__}` ({TOPIC_RU.get(topic, topic)})"
                items.append((n, title, ex[0] if ex else None))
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
        items.append((n, f"Группа по контексту `{name}` (общее условие + 5 заданий, показано одно)", q))
    sections.append(("1. Примеры по шаблонам генератора", items))

    no_verify = [q for q in math_json["questions"] if not q.get("verify")]
    sections.append((f"2. Задания профиля из `math.json` без автоматической проверки ({len(no_verify)})",
                     [(i, f"Задание {i}", q) for i, q in enumerate(no_verify, 1)]))
    lit_no_verify = [q for q in lit_json["questions"] if not q.get("verify")]
    return sections, n, len(no_verify), len(lit_no_verify)


def build_teacher(sections):
    parts = [INSTRUCTION_TEACHER]
    for si, (sec_title, items) in enumerate(sections):
        parts.append(f"## {sec_title}\n")
        if si == 0:
            parts.append("Для каждого шаблона показано первое задание, которое он создаёт в банке. Номер шаблона — в заголовке.\n")
        else:
            parts.append("Ответ этих заданий пересчитывает учитель. Здесь собраны все задания ручного набора без поля `verify`.\n")
        for n, title, q in items:
            if q is None:
                parts.append(f"### {n}. {title}\n\nШаблон не выдал ни одного задания (проверьте параметры).\n")
            else:
                parts.append(card_teacher(q, n, title))
    parts.append("## 3. Грамотность из `literacy.json` без автоматической проверки\n")
    parts.append("\n" + NOTE_LITERACY + "\n")
    return "\n".join(parts)


def build_translator(sections):
    parts = [INSTRUCTION_TRANSLATOR]
    for sec_title, items in sections:
        parts.append(f"## {sec_title}\n")
        for n, title, q in items:
            if q is None:
                parts.append(f"### {n}. {title}\n\nШаблон не выдал ни одного задания.\n")
            else:
                parts.append(card_translator(q, n, title))
    return "\n".join(parts)


def main():
    sections, n, n_math, n_lit = collect()
    with open(OUT_TEACHER, "w", encoding="utf-8") as f:
        f.write(build_teacher(sections))
    with open(OUT_TRANSLATOR, "w", encoding="utf-8") as f:
        f.write(build_translator(sections))
    print(f"docs/teacher-review.md и docs/translator-review.md: карточек {n}, без verify из math.json {n_math}, из literacy.json {n_lit}")


if __name__ == "__main__":
    main()
