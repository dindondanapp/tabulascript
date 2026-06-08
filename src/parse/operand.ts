/**
 * Operand resolution: turns a single token into a DateExpr leaf
 * (weekday / date / days / variable) by consulting Env.keywords and
 * Env.variables.
 *
 * The order is load-bearing — see `spec/grammar.ebnf`:
 *   1. weekday alias  (Env.keywords.weekdays, case-folded)
 *   2. numeric date   (d/m or d/m/y, with `*` wildcards)
 *   3. bare integer   (used as +N / -N day offsets)
 *   4. variable name  (Env.variables)
 *
 * If a candidate variable name collides with any keyword alias in the
 * KeywordIndex, parsing fails with `TabulaError`.
 */

import { TabulaError } from "../errors.js";
import { defaultKeywords } from "../keywords.js";
import type { CanonicalWeekday, DateExpr, Env, KeywordTables } from "../types.js";

// ─── KeywordIndex ─────────────────────────────────────────────────────────

/** Precomputed reverse lookups derived from a KeywordTables instance. */
export interface KeywordIndex {
  readonly weekdayAlias: ReadonlyMap<string, CanonicalWeekday>;
  readonly holidayAlias: ReadonlySet<string>;
  readonly eveAlias: ReadonlySet<string>;
  /** Union of all alias tokens — for variable-name collision detection. */
  readonly allAliases: ReadonlySet<string>;
}

const CANONICAL_WEEKDAYS: readonly CanonicalWeekday[] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "eve",
  "hol",
];

export function buildKeywordIndex(tables?: KeywordTables): KeywordIndex {
  const t = tables ?? defaultKeywords;
  const weekdayAlias = new Map<string, CanonicalWeekday>();
  const allAliases = new Set<string>();

  for (const canonical of CANONICAL_WEEKDAYS) {
    for (const alias of t.weekdays[canonical]) {
      const k = alias.toLowerCase();
      const prev = weekdayAlias.get(k);
      if (prev !== undefined && prev !== canonical) {
        throw new TabulaError(
          `Keyword alias "${alias}" assigned to both "${prev}" and "${canonical}"`,
        );
      }
      weekdayAlias.set(k, canonical);
      allAliases.add(k);
    }
  }

  const holidayAlias = new Set<string>();
  for (const alias of t.holidayAliases) {
    const k = alias.toLowerCase();
    holidayAlias.add(k);
    allAliases.add(k);
  }

  const eveAlias = new Set<string>();
  for (const alias of t.eveAliases) {
    const k = alias.toLowerCase();
    eveAlias.add(k);
    allAliases.add(k);
  }

  return { weekdayAlias, holidayAlias, eveAlias, allAliases };
}

// ─── Operand parsing ──────────────────────────────────────────────────────

/** Numeric-date detector — requires at least one slash. */
function tryParseNumericDate(token: string, line: number): DateExpr | null {
  const parts = token.split("/");
  if (parts.length < 2 || parts.length > 3) return null;

  const parseComponent = (raw: string, label: string, min: number, max: number): number | "*" => {
    const s = raw.trim();
    if (s === "*") return "*";
    if (!/^-?\d+$/.test(s)) {
      throw new TabulaError(`Invalid ${label} "${raw}" in date "${token}"`, line);
    }
    const n = Number.parseInt(s, 10);
    if (n < min || n > max) {
      throw new TabulaError(`${label} ${n} out of range in date "${token}"`, line);
    }
    return n;
  };

  // biome-ignore lint/style/noNonNullAssertion: parts.length >= 2
  const d = parseComponent(parts[0]!, "day", 1, 31);
  // biome-ignore lint/style/noNonNullAssertion: parts.length >= 2
  const m = parseComponent(parts[1]!, "month", 1, 12);
  const y =
    parts.length === 3 && parts[2] !== undefined
      ? parseComponent(parts[2], "year", 1000, 99999)
      : "*";

  return { kind: "date", d, m, y };
}

/** Whole-integer detector (used for day offsets). */
function tryParseInteger(token: string): number | null {
  if (!/^-?\d+$/.test(token)) return null;
  const n = Number.parseInt(token, 10);
  if (!Number.isSafeInteger(n)) return null;
  return n;
}

/**
 * Resolve a single operand token to a DateExpr leaf.
 *
 * `line` is used for error reporting. `env` is checked for variable presence;
 * a name unknown to `env.variables` AND not matching a keyword raises
 * `TabulaError`.
 */
export function parseOperand(
  token: string,
  line: number,
  env: Env,
  keywords: KeywordIndex,
): DateExpr {
  const trimmed = token.trim();
  if (trimmed === "") {
    throw new TabulaError("Empty operand", line);
  }

  // 1. Weekday alias?
  const wk = keywords.weekdayAlias.get(trimmed.toLowerCase());
  if (wk !== undefined) {
    return { kind: "weekday", value: wk };
  }

  // 2. Numeric date?
  const date = tryParseNumericDate(trimmed, line);
  if (date !== null) return date;

  // 3. Bare integer?
  const n = tryParseInteger(trimmed);
  if (n !== null) return { kind: "days", value: n };

  // 4. Variable name. Collision with any keyword alias is a hard error.
  const lower = trimmed.toLowerCase();
  if (keywords.allAliases.has(lower)) {
    throw new TabulaError(
      `Variable name "${trimmed}" collides with keyword alias; rename the variable`,
      line,
    );
  }
  // `Object.hasOwn` (not `in`) so inherited names like `constructor` /
  // `toString` / `__proto__` aren't mistaken for declared variables.
  if (!Object.hasOwn(env.variables, trimmed)) {
    throw new TabulaError(`Unknown variable "${trimmed}"`, line);
  }
  return { kind: "variable", name: trimmed };
}
