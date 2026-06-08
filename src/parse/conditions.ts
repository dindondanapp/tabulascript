/**
 * Condition parsing.
 *
 * A condition is a comma-separated list of OR-terms. Each term is either
 * a holiday/eve special (resolved via Env.keywords.{holiday,eve}Aliases),
 * or a range — a date_expr followed by an optional `-` and another
 * date_expr.
 *
 * Note on the holiday/eve disambiguation: a token like `dom` matches both
 * `holidayAliases` (becomes `{ kind: "holiday" }`) and `weekdayAlias`
 * under canonical "hol" (becomes a weekday operand). `holidayAliases` are
 * resolved ONLY in single-operand condition context (no `-`, no operators).
 * In any range / expression context the token resolves as a weekday alias.
 * The `!`-suffix variants
 * (`dom!`, `sun!`, etc.) are weekday-only and never become specials.
 */

import { TabulaError } from "../errors.js";
import type { Condition, Env, Interval } from "../types.js";
import { parseDateExpression } from "./expression.js";
import type { KeywordIndex } from "./operand.js";

/**
 * Split a condition string into top-level comma-separated terms. Commas
 * inside parentheses are preserved.
 */
function splitTopLevelByComma(condition: string, line: number): string[] {
  const out: string[] = [];
  let buf = "";
  let depth = 0;
  for (let i = 0; i < condition.length; i++) {
    const c = condition.charAt(i);
    if (c === "(") {
      depth++;
      buf += c;
      continue;
    }
    if (c === ")") {
      depth--;
      if (depth < 0) throw new TabulaError('Unmatched parenthesis ")"', line);
      buf += c;
      continue;
    }
    if (c === "," && depth === 0) {
      out.push(buf);
      buf = "";
      continue;
    }
    buf += c;
  }
  if (depth !== 0) throw new TabulaError('Unmatched parenthesis "("', line);
  out.push(buf);
  return out;
}

/**
 * Split a single term into `[lhs, rhs]` at the range-separator `-`, or `null`
 * if the term is a single date expression (a point interval).
 *
 * `-` is overloaded: it is BOTH the range separator AND the subtract-days
 * operator. They are told apart by what follows the dash — a `-` whose
 * right-hand operand is a bare integer is subtraction (it belongs inside the
 * date expression and is handled by parse/expression.ts); any other top-level
 * `-` is the range separator. A range endpoint is never a bare integer, so
 * this is unambiguous. Hyphens inside parentheses never count.
 *
 * Example: `easter-42-easter-2` → range `[easter-42, easter-2]`. The first
 * dash is followed by `42` (subtraction); the second by `easter` (the range
 * separator); the third by `2` (subtraction, inside the rhs expression).
 */
function splitRange(term: string): [string, string] | null {
  let depth = 0;
  for (let i = 0; i < term.length; i++) {
    const c = term.charAt(i);
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "-" && depth === 0 && isRangeSeparator(term.slice(i + 1))) {
      return [term.slice(0, i), term.slice(i + 1)];
    }
  }
  return null;
}

/**
 * Decide whether a top-level `-` is the range separator (vs. the subtract-days
 * operator) by inspecting its right-hand operand: the leading token after the
 * dash, up to the next operator / parenthesis / comma / space. A bare integer
 * means subtraction; anything else (a date, weekday, variable, or a
 * parenthesised sub-expression) means the range separator.
 */
function isRangeSeparator(afterDash: string): boolean {
  const operand = afterDash.replace(/^\s+/, "").match(/^[^+\-><(),\s]+/);
  // Empty, or starts with "(" / another operator — let the date-expression
  // parser handle it; treat the dash as the range separator.
  if (operand === null) return true;
  return !/^\d+$/.test(operand[0]);
}

/** Parse one term into an Interval. */
function parseTerm(term: string, line: number, env: Env, keywords: KeywordIndex): Interval {
  const t = term.trim();
  if (t === "") {
    throw new TabulaError("Empty condition term", line);
  }

  const range = splitRange(t);

  if (range === null) {
    // Single operand — check holiday/eve specials first (these alias-table
    // tokens become wildcards only here, not inside an expression/range).
    const lower = t.toLowerCase();
    if (keywords.holidayAlias.has(lower)) return { kind: "holiday" };
    if (keywords.eveAlias.has(lower)) return { kind: "eve" };

    // Otherwise: point interval (start === end).
    const expr = parseDateExpression(t, line, env, keywords);
    return { kind: "range", start: expr, end: expr };
  }

  const [lhs, rhs] = range;
  const start = parseDateExpression(lhs, line, env, keywords);
  const end = parseDateExpression(rhs, line, env, keywords);
  return { kind: "range", start, end };
}

/** Parse a complete condition (comma-separated OR list). */
export function parseCondition(
  condition: string,
  line: number,
  env: Env,
  keywords: KeywordIndex,
): Condition {
  const terms = splitTopLevelByComma(condition, line);
  return terms.map((t) => parseTerm(t, line, env, keywords));
}
