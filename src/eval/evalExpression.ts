/**
 * Date-expression evaluation.
 *
 *   evalDateExpression(expr, today, env) → CivilDate
 *
 * Three behaviours worth calling out:
 *
 *   • `>` / `<` require a weekday on the LHS — a non-weekday LHS raises
 *     `TabulaError` rather than being silently coerced.
 *
 *   • `+` / `-` arithmetic works on `CivilDate` via `addDays`, so it is pure
 *     calendar-day arithmetic with no timezone or DST effects.
 *
 *   • `d == 31` resolves to the last day of the month — a useful idiom for
 *     "the last day of every month" via `31/*`.
 *
 * Any out-of-range day is CLAMPED to the last day of its month (so `30/2`
 * resolves to Feb 28/29, and `31/4` to Apr 30); it never spills into the
 * next month.
 */

import { addDays, civilDate, daysInMonth, weekday as weekdayOf } from "../civilDate.js";
import { TabulaError } from "../errors.js";
import type { CanonicalWeekday, CivilDate, DateExpr, Env, Weekday } from "../types.js";

/** Canonical weekday → 0..6 (Mon=0, …, Sun=6) — matches `weekday()` output
 *  and the canonical weekday order `["mon","tue","wed","thu","fri","eve","hol"]`. */
export const WEEKDAY_POS: Readonly<Record<CanonicalWeekday, Weekday>> = Object.freeze({
  mon: 0,
  tue: 1,
  wed: 2,
  thu: 3,
  fri: 4,
  eve: 5,
  hol: 6,
});

/** Construct a CivilDate from raw components, tolerating overflow.
 *  Month overflow normalises by year. Any day past the end of the month — the
 *  `d == 31` "last day" idiom and impossible dates like `30/2` alike — is
 *  clamped to that month's last day. A day ≤ 0 (not reachable from parsed
 *  input, where days are 1..31) clamps to the first. */
function civilDateFromComponents(yIn: number, mIn: number, dIn: number): CivilDate {
  let y = yIn;
  let m = mIn;
  // Normalise month into 1..12, carrying into year.
  while (m > 12) {
    m -= 12;
    y += 1;
  }
  while (m < 1) {
    m += 12;
    y -= 1;
  }

  // Clamp the day into [1, last-day-of-month]. This subsumes the `d == 31`
  // "last day of the month" idiom and coerces out-of-range days (`30/2`,
  // `31/4`, …) to the month's final day instead of spilling into the next.
  const monthLen = daysInMonth(y, m);
  const d = dIn > monthLen ? monthLen : dIn < 1 ? 1 : dIn;
  return civilDate(y, m, d);
}

export function evalDateExpression(expr: DateExpr, today: CivilDate, env: Env): CivilDate {
  switch (expr.kind) {
    case "date": {
      const y = expr.y === "*" ? today.y : expr.y;
      const m = expr.m === "*" ? today.m : expr.m;
      const d = expr.d === "*" ? today.d : expr.d;
      return civilDateFromComponents(y, m, d);
    }

    case "variable": {
      // `Object.hasOwn` (not bracket access alone) so inherited names like
      // `constructor` / `__proto__` resolve as "undefined variable" rather
      // than surfacing a prototype value.
      if (!Object.hasOwn(env.variables, expr.name)) {
        throw new TabulaError(`Undefined variable '${expr.name}'`);
      }
      const byYear = env.variables[expr.name];
      if (byYear === undefined) {
        throw new TabulaError(`Undefined variable '${expr.name}'`);
      }
      const v = byYear[today.y];
      if (v === undefined) {
        throw new TabulaError(`No variable '${expr.name}' value for year ${today.y}`);
      }
      return v;
    }

    case "binop": {
      const { op, left, right } = expr;

      if (op === "+" || op === "-") {
        if (right.kind !== "days") {
          throw new TabulaError(
            `Sum error: only a number of days can be added to a date (got ${right.kind} on RHS of '${op}')`,
          );
        }
        const lhsDate = evalDateExpression(left, today, env);
        const offset = op === "+" ? right.value : -right.value;
        return addDays(lhsDate, offset);
      }

      if (op === ">" || op === "<") {
        // A non-weekday LHS has no defensible meaning here — surface it loudly
        // rather than silently coercing it to a weekday.
        if (left.kind !== "weekday") {
          throw new TabulaError(
            `Comparator error: only a weekday can be compared with a date on '${op}' (got ${left.kind} on LHS)`,
          );
        }
        const rhsDate = evalDateExpression(right, today, env);
        const targetWd: Weekday = WEEKDAY_POS[left.value];
        const rhsWd: Weekday = weekdayOf(rhsDate);
        let diff = targetWd - rhsWd;
        if (op === ">" && diff < 0) diff += 7;
        else if (op === "<" && diff > 0) diff -= 7;
        return addDays(rhsDate, diff);
      }

      throw new TabulaError(`Unknown binary operator '${op as string}'`);
    }

    case "weekday":
      // A bare weekday outside a range/weekday-LHS context cannot be
      // evaluated to a calendar date.
      throw new TabulaError(
        `Cannot evaluate a bare weekday '${expr.value}' as a calendar date; weekdays only appear inside ranges or as LHS of '>' / '<'`,
      );

    case "days":
      throw new TabulaError(
        `Cannot evaluate a bare day count (${expr.value}) as a calendar date; integers only appear on the RHS of '+' / '_'`,
      );
  }
}
