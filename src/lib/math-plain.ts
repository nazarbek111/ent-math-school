/**
 * Перевод TeX-разметки в обычную запись (для калькулятора проверки и для подписей, которые читает программа).
 * Чистая функция: без серверных импортов, можно использовать где угодно.
 */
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

