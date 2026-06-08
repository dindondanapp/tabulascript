/**
 * Default holiday and eve calendars.
 *
 * The default Italian civic sets, externalised into injectable calendars so
 * a multi-country product can override them per locale.
 *
 * Default holidays = Sundays + fixed civic dates:
 *   1/1   Capodanno
 *   6/1   Epifania
 *   15/8  Ferragosto
 *   1/11  Ognissanti
 *   8/12  Immacolata
 *   25/12 Natale
 *
 * Default eves = Saturdays + the day-before-feast set:
 *   31/12 San Silvestro
 *   5/1   Vigilia dell'Epifania
 *   14/8  Vigilia di Ferragosto
 *   31/10 Vigilia di Ognissanti
 *   7/12  Vigilia dell'Immacolata
 *   24/12 Vigilia di Natale
 *
 * (Easter-relative holy days are NOT baked in — they come through host-
 * side `Env.variables` and are matched via date/range conditions, not
 * via the holiday/eve wildcards.)
 */

import { weekday as weekdayOf } from "../civilDate.js";
import type { CivilDate, HolidayCalendar, Weekday } from "../types.js";

const SUNDAY: Weekday = 6;
const SATURDAY: Weekday = 5;

export const defaultHolidayCalendar: HolidayCalendar = Object.freeze({
  fixedDates: Object.freeze([
    { m: 1, d: 1 },
    { m: 1, d: 6 },
    { m: 8, d: 15 },
    { m: 11, d: 1 },
    { m: 12, d: 8 },
    { m: 12, d: 25 },
  ]),
  weekdays: new Set<Weekday>([SUNDAY]),
});

export const defaultEveCalendar: HolidayCalendar = Object.freeze({
  fixedDates: Object.freeze([
    { m: 12, d: 31 },
    { m: 1, d: 5 },
    { m: 8, d: 14 },
    { m: 10, d: 31 },
    { m: 12, d: 7 },
    { m: 12, d: 24 },
  ]),
  weekdays: new Set<Weekday>([SATURDAY]),
});

/** True if `date` falls on any weekday or fixed-date in `cal`. */
export function matchesCalendar(date: CivilDate, cal: HolidayCalendar): boolean {
  if (cal.weekdays.has(weekdayOf(date))) return true;
  for (const fd of cal.fixedDates) {
    if (fd.m === date.m && fd.d === date.d) return true;
  }
  return false;
}
