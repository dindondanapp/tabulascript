/**
 * Date-expression parser.
 *
 * Implements precedence-climbing (Pratt) for the four operators `>` `<`
 * `+` `-`, ALL at one precedence level, LEFT-ASSOCIATIVE. There is
 * deliberately no operator precedence; the shape is locked by the
 * conformance corpus.
 *
 * The tokenizer is a simple cursor over the source string: at each
 * position the parser asks for the next primary (operand, possibly
 * parenthesised) and then a binary operator. Whitespace between tokens
 * is silently consumed.
 */

import { TabulaError } from "../errors.js";
import type { BinOp, DateExpr, Env } from "../types.js";
import type { KeywordIndex } from "./operand.js";
import { parseOperand } from "./operand.js";

// Note: by the time a date expression reaches this parser, the condition-level
// range separator `-` has already been split off (see parse/conditions.ts), so
// every `-` here is unambiguously the subtract-days operator.
const OPERATORS: ReadonlySet<string> = new Set([">", "<", "+", "-"]);

/**
 * Cap on parenthesis-nesting depth. Both recursive paths in this module —
 * `stripBalancedParens` and the `parseDateExpression` → `parsePrimary`
 * cycle — descend one frame per nested paren layer. Without a bound, a
 * source like `((((…))))` overflows the call stack (uncaught `RangeError`).
 * Real date expressions never approach this; 64 is a generous ceiling.
 */
const MAX_EXPR_DEPTH = 64;

function isOperator(ch: string): ch is BinOp {
  return OPERATORS.has(ch);
}

/** Strips a balanced surrounding pair of parentheses, if present. */
function stripBalancedParens(s: string, line: number, depth = 0): string {
  if (depth > MAX_EXPR_DEPTH) {
    throw new TabulaError(`Expression nesting too deep (max ${MAX_EXPR_DEPTH})`, line);
  }
  const t = s.trim();
  if (t.length < 2 || t.charAt(0) !== "(" || t.charAt(t.length - 1) !== ")") return s;
  // Confirm the outer parens are matched (not e.g. `(a)+(b)`).
  let bal = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t.charAt(i);
    if (c === "(") bal++;
    else if (c === ")") {
      bal--;
      if (bal === 0 && i < t.length - 1) return s; // outer pair closes early
      if (bal < 0) throw new TabulaError('Unmatched parenthesis ")"', line);
    }
  }
  if (bal !== 0) throw new TabulaError('Unmatched parenthesis "("', line);
  return stripBalancedParens(t.slice(1, -1), line, depth + 1);
}

/**
 * Split `expr` at top-level binary operators into `[primary, op, primary, op, …, primary]`.
 * Surrounding parens are stripped recursively when the entire expression is wrapped.
 */
function splitTopLevel(expr: string, line: number): { primaries: string[]; ops: BinOp[] } {
  const e = stripBalancedParens(expr, line);
  const primaries: string[] = [];
  const ops: BinOp[] = [];
  let buf = "";
  let depth = 0;

  for (let i = 0; i < e.length; i++) {
    const c = e.charAt(i);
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
    if (depth === 0 && isOperator(c)) {
      primaries.push(buf);
      ops.push(c);
      buf = "";
      continue;
    }
    buf += c;
  }
  if (depth !== 0) throw new TabulaError('Unmatched parenthesis "("', line);
  primaries.push(buf);

  return { primaries, ops };
}

/** Parse one primary (parenthesised expression or single operand). */
function parsePrimary(
  text: string,
  line: number,
  env: Env,
  keywords: KeywordIndex,
  depth: number,
): DateExpr {
  const t = text.trim();
  if (t === "") {
    throw new TabulaError("Missing operand", line);
  }
  // If the whole primary is parenthesised, recurse on the body.
  if (t.charAt(0) === "(" || t.charAt(t.length - 1) === ")") {
    const inner = stripBalancedParens(t, line);
    if (inner !== t) {
      return parseDateExpression(inner, line, env, keywords, depth + 1);
    }
    // Mismatched / partial parens — fall through to operand and likely throw.
  }
  return parseOperand(t, line, env, keywords);
}

/**
 * Public entry: parse a date expression substring into a DateExpr tree.
 * The string may contain whitespace and parentheses. All four binary
 * operators are at the same precedence and left-associative.
 */
export function parseDateExpression(
  expr: string,
  line: number,
  env: Env,
  keywords: KeywordIndex,
  depth = 0,
): DateExpr {
  if (depth > MAX_EXPR_DEPTH) {
    throw new TabulaError(`Expression nesting too deep (max ${MAX_EXPR_DEPTH})`, line);
  }
  const { primaries, ops } = splitTopLevel(expr, line);

  if (primaries.length === 0) {
    throw new TabulaError("Empty expression", line);
  }

  // biome-ignore lint/style/noNonNullAssertion: primaries.length >= 1
  let left: DateExpr = parsePrimary(primaries[0]!, line, env, keywords, depth);
  for (let i = 0; i < ops.length; i++) {
    // biome-ignore lint/style/noNonNullAssertion: lengths checked by splitTopLevel
    const op: BinOp = ops[i]!;
    // biome-ignore lint/style/noNonNullAssertion: primaries[i+1] exists when ops[i] exists
    const right = parsePrimary(primaries[i + 1]!, line, env, keywords, depth);
    left = { kind: "binop", op, left, right };
  }
  return left;
}
