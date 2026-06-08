/**
 * Top-level evaluator.
 *
 *   evaluate(ast, env, range) → DayMap
 *
 * Iterates every civil day in `[range.start, range.end]` inclusively
 * (always producing a key per day, even if no block matches), and for each
 * day visits every timetable block's case list in source order. The LAST
 * matching case per block wins — this is the seam that makes
 * `applyOverrides` work, since override cases are appended last.
 *
 * The output shape uses zero-padded ISO date keys (`"YYYY-MM-DD"`) and
 * numeric `TypeId` for the inner map. Times are normalised by the parser
 * to canonical `HH:MM`.
 *
 * No I/O. No JS Date. Pure function of `(ast, env, range)`.
 */

import { addDays, compare, formatISO } from "../civilDate.js";
import type { CivilDate, Env, TabulaAST, TimeSlot, TypeId } from "../types.js";
import { defaultEveCalendar, defaultHolidayCalendar } from "./holidayCalendar.js";
import { type ResolvedCalendars, matchInterval } from "./matchInterval.js";

export interface DateRange {
  readonly start: CivilDate;
  readonly end: CivilDate;
}

/** Per-day map: ISO date string → block type id → time slot list.
 *  An empty inner map indicates "no block matched today". */
export type DayMap = Record<string, Record<TypeId, TimeSlot[]>>;

export function resolveCalendars(env: Env): ResolvedCalendars {
  return {
    holidays: env.holidays ?? defaultHolidayCalendar,
    eves: env.eves ?? defaultEveCalendar,
  };
}

/** Predicate: does this day satisfy the case's AND chain of OR conditions? */
function matchConditions(
  date: CivilDate,
  conditions: TabulaAST["structure"][number][number]["conditions"],
  env: Env,
  calendars: ResolvedCalendars,
): boolean {
  for (const orList of conditions) {
    let anyMatch = false;
    for (const interval of orList) {
      if (matchInterval(date, interval, env, calendars)) {
        anyMatch = true;
        break;
      }
    }
    if (!anyMatch) return false;
  }
  return true;
}

export function evaluate(ast: TabulaAST, env: Env, range: DateRange): DayMap {
  if (compare(range.start, range.end) > 0) {
    return {};
  }
  const calendars = resolveCalendars(env);

  const out: DayMap = {};
  let cursor: CivilDate = range.start;
  while (compare(cursor, range.end) <= 0) {
    const dayKey = formatISO(cursor);
    const dayResult: Record<TypeId, TimeSlot[]> = {};

    for (const [typeIdStr, cases] of Object.entries(ast.structure)) {
      const typeId = Number(typeIdStr);
      // Iterate in source order; later matches overwrite earlier ones.
      // This is the seam through which override cases (appended at the
      // end of the list by `applyOverrides`) take precedence.
      for (const c of cases) {
        if (matchConditions(cursor, c.conditions, env, calendars)) {
          dayResult[typeId] = c.times.slice();
        }
      }
    }

    out[dayKey] = dayResult;
    cursor = addDays(cursor, 1);
  }

  return out;
}
