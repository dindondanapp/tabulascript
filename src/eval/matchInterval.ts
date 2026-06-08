/**
 * Interval-matching predicate.
 *
 *   matchInterval(date, interval, env, calendars) → boolean
 *
 * Three dispatch arms:
 *
 *   • `{ kind: "holiday" }` — true if the date matches `calendars.holidays`
 *     (default: Sundays + Italian civic holidays).
 *
 *   • `{ kind: "eve" }` — true if the date matches `calendars.eves`
 *     (default: Saturdays + Italian civic eves).
 *
 *   • `{ kind: "range", start, end }` — two sub-cases:
 *       – BOTH endpoints are weekday → position-arithmetic check
 *         using `WEEKDAY_POS` (Mon=0..Sun=6).
 *       – Otherwise → evaluate both endpoints to CivilDates and check
 *         inclusive containment, with wrap-around semantics when
 *         `start > end` (used for year-crossing intervals like 25/12-6/1).
 */

import { compare, weekday as weekdayOf } from "../civilDate.js";
import type { CivilDate, Env, HolidayCalendar, Interval } from "../types.js";
import { WEEKDAY_POS, evalDateExpression } from "./evalExpression.js";
import { matchesCalendar } from "./holidayCalendar.js";

export interface ResolvedCalendars {
  readonly holidays: HolidayCalendar;
  readonly eves: HolidayCalendar;
}

export function matchInterval(
  date: CivilDate,
  interval: Interval,
  env: Env,
  calendars: ResolvedCalendars,
): boolean {
  if (interval.kind === "holiday") {
    return matchesCalendar(date, calendars.holidays);
  }
  if (interval.kind === "eve") {
    return matchesCalendar(date, calendars.eves);
  }

  // interval.kind === "range"
  const { start, end } = interval;

  // Weekday-weekday range: pure position arithmetic, no calendar work.
  if (start.kind === "weekday" && end.kind === "weekday") {
    const startPos = WEEKDAY_POS[start.value];
    const endPos = WEEKDAY_POS[end.value];
    const wd = weekdayOf(date);
    return startPos <= wd && wd <= endPos;
  }

  // Mixed or date-range: resolve both endpoints and check containment.
  const startDate = evalDateExpression(start, date, env);
  const endDate = evalDateExpression(end, date, env);

  if (compare(startDate, endDate) <= 0) {
    // Normal interval: start ≤ today ≤ end.
    return compare(date, startDate) >= 0 && compare(date, endDate) <= 0;
  }
  // Wrap-around (e.g., 25/12-6/1 within a single year context):
  //   today ≤ end OR today ≥ start.
  return compare(date, endDate) <= 0 || compare(date, startDate) >= 0;
}
