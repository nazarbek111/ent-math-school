# Генератор банка задач

`python3 scripts/generators/gen_bank.py` пересоздаёт `content/questions/math-bank.json` (профиль) и `content/questions/literacy-bank.json` (грамотность). Нужен Python 3.12+ и `sympy` (`python3 -m pip install sympy`). Если системный pip сломан: `python3 -m venv .venv-gen && .venv-gen/bin/pip install sympy && .venv-gen/bin/python scripts/generators/gen_bank.py`.

- `core.py` — сборка задачи (4 варианта / 6 для multiple / matching), числа и форматирование, проверка различимости вариантов.
- `p_numbers.py`, `p_algebra.py`, `p_geometry.py` — шаблоны по 18 темам спецификации профиля (`TEMPLATES` внизу файла: шаблон и сколько задач сделать).
- `p_context.py` — группы «по контексту» (общее условие + 5 заданий).
- `lit.py` — математическая грамотность, 10 тем.

Правила шаблона: верный ответ вычисляется из параметров; каждый неверный вариант — конкретная типичная ошибка с `trap`; разбор по шагам, шаг с ошибкой помечен `mistake`; где ответ числовой — `verify` (его пересчитывает `npm run verify:answers`). Вручную `math-bank.json` не правьте — правьте шаблон и перегенерируйте.
