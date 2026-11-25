/**
 * Безопасный калькулятор для поля `verify.expr` в задачах с числовым ответом.
 * Поддерживает: числа, + − * / ^, скобки, унарный минус, sqrt(), abs(), pi, e.
 * Никакого eval: только разбор токенов.
 */

const FUNCS: Record<string, (x: number) => number> = { sqrt: Math.sqrt, abs: Math.abs };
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
    } else if ("+-*/^()".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
    } else {
      throw new Error(`недопустимый символ «${c}» в выражении «${src}»`);
    }
  }
  return out;
}

/** Вычисляет выражение. Бросает ошибку при синтаксических проблемах. */
export function evalExpr(src: string): number {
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
      if (t.v in CONSTS) return CONSTS[t.v];
      if (t.v in FUNCS) {
        if (!eat("(")) throw new Error(`после ${t.v} ожидается «(» в «${src}»`);
        const arg = expr();
        if (!eat(")")) throw new Error(`не закрыта скобка в «${src}»`);
        return FUNCS[t.v](arg);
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
 * Разбирает текст варианта ответа как число.
 * Принимает «−» (U+2212), «–», запятую как десятичный разделитель и пробелы.
 * Возвращает null, если это не число (например, «x = 3» или «√2/2»).
 */
export function parseOption(text: string): number | null {
  const s = text.replace(/[−–]/g, "-").replace(/\s+/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s) && !/^-?\d+\/\d+$/.test(s)) return null;
  if (s.includes("/")) {
    const [a, b] = s.split("/").map(Number);
    return a / b;
  }
  return Number(s);
}

export type VerifyResult = { ok: true; value: number } | { ok: false; reason: string };

/** Сверяет вычисленное значение выражения с верным вариантом ответа. */
export function verifyNumericAnswer(expr: string, correctOptionText: string): VerifyResult {
  let value: number;
  try {
    value = evalExpr(expr);
  } catch (e) {
    return { ok: false, reason: (e as Error).message };
  }
  const expected = parseOption(correctOptionText);
  if (expected === null) return { ok: false, reason: `верный вариант «${correctOptionText}» не является числом` };
  if (!Number.isFinite(value)) return { ok: false, reason: `выражение «${expr}» даёт не конечное число` };
  if (Math.abs(value - expected) > 1e-9) {
    return { ok: false, reason: `выражение «${expr}» = ${value}, а верный вариант «${correctOptionText}» = ${expected}` };
  }
  return { ok: true, value };
}
