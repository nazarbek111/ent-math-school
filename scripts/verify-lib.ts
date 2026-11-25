/**
 * Безопасный калькулятор для поля `verify` в заданиях и разбор текстов вариантов.
 * Поддерживает: числа, + − * / ^, скобки, унарный минус, переменные, sqrt, abs, sin, cos, tan, log(основание, x), lg, ln,
 * константы pi и e, запятая как разделитель аргументов. Никакого eval: только разбор токенов.
 */

const FUNCS: Record<string, (...a: number[]) => number> = {
  sqrt: (x) => Math.sqrt(x),
  abs: (x) => Math.abs(x),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  tg: (x) => Math.tan(x),
  lg: (x) => Math.log10(x),
  ln: (x) => Math.log(x),
  log: (b, x) => Math.log(x) / Math.log(b),
};
const ARITY: Record<string, number> = { sqrt: 1, abs: 1, sin: 1, cos: 1, tan: 1, tg: 1, lg: 1, ln: 1, log: 2 };
const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E };

type Tok = { t: "num"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " ") {
      i++;
    } else if (/[0-9.]/.test(c)) {
      const m = /^\d*\.?\d+/.exec(src.slice(i));
      if (!m) throw new Error(`некорректное число в «${src}»`);
      out.push({ t: "num", v: Number(m[0]) });
      i += m[0].length;
    } else if (/[a-z]/.test(c)) {
      const m = /^[a-z]+/.exec(src.slice(i))!;
      out.push({ t: "id", v: m[0] });
      i += m[0].length;
    } else if ("+-*/^(),".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
    } else {
      throw new Error(`недопустимый символ «${c}» в выражении «${src}»`);
    }
  }
  return out;
}

/** Вычисляет выражение. vars — значения переменных (например, { x: 2 }). Бросает ошибку при проблемах. */
export function evalExpr(src: string, vars: Record<string, number> = {}): number {
  const toks = tokenize(src);
  let pos = 0;
  const peek = () => toks[pos];
  const eat = (v: string) => {
    const t = toks[pos];
    if (t?.t === "op" && t.v === v) {
      pos++;
      return true;
    }
    return false;
  };

  // expr := term (('+'|'-') term)*
  function expr(): number {
    let v = term();
    for (;;) {
      if (eat("+")) v += term();
      else if (eat("-")) v -= term();
      else return v;
    }
  }
  // term := unary (('*'|'/') unary)*
  function term(): number {
    let v = unary();
    for (;;) {
      if (eat("*")) v *= unary();
      else if (eat("/")) v /= unary();
      else return v;
    }
  }
  // unary := '-' unary | power
  function unary(): number {
    if (eat("-")) return -unary();
    return power();
  }
  // power := atom ('^' unary)?   (правоассоциативно)
  function power(): number {
    const base = atom();
    if (eat("^")) return base ** unary();
    return base;
  }
  function atom(): number {
    const t = peek();
    if (!t) throw new Error(`неожиданный конец выражения «${src}»`);
    if (t.t === "num") {
      pos++;
      return t.v;
    }
    if (t.t === "id") {
      pos++;
      if (t.v in vars) return vars[t.v];
      if (t.v in CONSTS) return CONSTS[t.v];
      if (t.v in FUNCS) {
        if (!eat("(")) throw new Error(`после ${t.v} ожидается «(» в «${src}»`);
        const args = [expr()];
        while (eat(",")) args.push(expr());
        if (!eat(")")) throw new Error(`не закрыта скобка в «${src}»`);
        if (args.length !== ARITY[t.v]) throw new Error(`${t.v} принимает ${ARITY[t.v]} аргумент(а) в «${src}»`);
        return FUNCS[t.v](...args);
      }
      throw new Error(`неизвестное имя «${t.v}» в «${src}»`);
    }
    if (eat("(")) {
      const v = expr();
      if (!eat(")")) throw new Error(`не закрыта скобка в «${src}»`);
      return v;
    }
    throw new Error(`неожиданный токен «${t.v}» в «${src}»`);
  }

  const result = expr();
  if (pos !== toks.length) throw new Error(`лишние символы в выражении «${src}»`);
  return result;
}

/**
 * Разбирает текст варианта ответа как число или простое выражение:
 * «−», «–», запятая как десятичный разделитель, проценты, √ (с числом или в скобках), π, ², ³,
 * неявное умножение (2√3, 6π). Возвращает null, если это не число и не выражение (например, «x = 3», «(−2; 2)»).
 */
/** Варианты хранятся с TeX-разметкой ($\\sqrt{2}/2$): переводим в обычную запись для калькулятора. */
export function latexToPlain(text: string): string {
  let s = text.replace(/\$/g, "");
  for (let i = 0; i < 3; i++) s = s.replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, "(($1)/($2))");
  return s
    .replace(/\\sqrt\{([^{}]*)\}/g, "sqrt($1)")
    .replace(/\^\{\\circ\}|\\circ/g, "")
    .replace(/\\%/g, "%")
    .replace(/\\cdot|\\times/g, "·")
    .replace(/\\pi/g, "π")
    .replace(/\^\{([^{}]*)\}/g, "^($1)")
    .replace(/\\operatorname\{([^{}]*)\}/g, "$1")
    .replace(/\\left|\\right|\\[, ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseOptionExpr(text: string): number | null {
  let s = latexToPlain(text).replace(/[−–]/g, "-").replace(/\s+/g, "").replace(/,/g, ".").replace(/[°%]/g, "").replace(/·/g, "*");
  // верхние индексы: ⁻² → ^(-2), ⁵ → ^(5)
  s = s.replace(/⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => {
    const neg = m.startsWith("⁻");
    const digits = [...m.replace("⁻", "")].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)).join("");
    return `^(${neg ? "-" : ""}${digits})`;
  });
  s = s.replace(/π/g, "pi").replace(/√\(/g, "sqrt(");
  s = s.replace(/√(\d+(\.\d+)?)/g, "sqrt($1)");
  s = s.replace(/(\d|\))(?=(sqrt|pi|\())/g, "$1*");
  s = s.replace(/tg/g, "tan");
  if (!/^[0-9a-z+\-*/^().,]+$/.test(s)) return null;
  try {
    const v = evalExpr(s);
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** Совместимость: только числа и простые дроби. */
export function parseOption(text: string): number | null {
  return parseOptionExpr(text);
}

export type VerifyResult = { ok: true; value: number } | { ok: false; reason: string };

const EPS = 1e-9;

/** single: значение expr равно верному варианту. */
export function verifyNumericAnswer(expr: string, correctOptionText: string): VerifyResult {
  let value: number;
  try {
    value = evalExpr(expr);
  } catch (e) {
    return { ok: false, reason: (e as Error).message };
  }
  const expected = parseOptionExpr(correctOptionText);
  if (expected === null) return { ok: false, reason: `верный вариант «${correctOptionText}» не является числом или выражением` };
  if (!Number.isFinite(value)) return { ok: false, reason: `выражение «${expr}» даёт не конечное число` };
  if (Math.abs(value - expected) > EPS) {
    return { ok: false, reason: `выражение «${expr}» = ${value}, а верный вариант «${correctOptionText}» = ${expected}` };
  }
  return { ok: true, value };
}

/**
 * multiple: предикат zero(x) = 0 выполняется ровно для верных вариантов.
 * Все варианты должны быть числами/выражениями. Число верных должно быть 1–3.
 */
export function verifyZeroPredicate(
  zero: string,
  options: { text: string; correct: boolean }[],
): { ok: true; correct: number } | { ok: false; reason: string } {
  let correctCount = 0;
  for (const o of options) {
    const x = parseOptionExpr(o.text);
    if (x === null) return { ok: false, reason: `вариант «${o.text}» не является числом — предикат не проверить` };
    let v: number;
    try {
      v = evalExpr(zero, { x });
    } catch (e) {
      return { ok: false, reason: (e as Error).message };
    }
    const isRoot = Math.abs(v) < EPS;
    if (isRoot !== o.correct) {
      return { ok: false, reason: `вариант «${o.text}»: по предикату ${isRoot ? "верный" : "неверный"}, в банке ${o.correct ? "верный" : "неверный"}` };
    }
    if (o.correct) correctCount++;
  }
  if (correctCount < 1 || correctCount > 3) return { ok: false, reason: `верных ${correctCount}, по правилу ЕНТ нужно от 1 до 3` };
  return { ok: true, correct: correctCount };
}

/**
 * matching: для каждой проверяемой пары значение expr (от левой части) равно числу правой части.
 * Нечисловая правая часть проверке не подлежит — такие пары должны отсутствовать в verify.
 */
export function verifyPairs(
  checks: { left: string; expr: string }[],
  pairs: { left: string; right: string }[],
): { ok: true; checked: number } | { ok: false; reason: string } {
  for (const c of checks) {
    const pair = pairs.find((p) => p.left === c.left);
    if (!pair) return { ok: false, reason: `пара «${c.left}» не найдена в задании` };
    let v: number;
    try {
      v = evalExpr(c.expr);
    } catch (e) {
      return { ok: false, reason: (e as Error).message };
    }
    const r = parseOptionExpr(pair.right);
    if (r === null) return { ok: false, reason: `правая часть «${pair.right}» не число` };
    if (Math.abs(v - r) > EPS) return { ok: false, reason: `пара «${c.left}»: выражение = ${v}, а правая часть = ${r}` };
  }
  return { ok: true, checked: checks.length };
}

/**
 * verify.expr, который является голым числом, — не вычисление: ответ просто переписан в поле.
 * Такие задания должны вычисляться из условия, например «(30/2-3)/2» вместо «6».
 */
export function isBareNumber(expr: string): boolean {
  return /^\s*[-+]?\d+([.,]\d+)?\s*$/.test(expr);
}
