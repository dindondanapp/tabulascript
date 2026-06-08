/**
 * Public surface of `@dindondanapp/tabulascript`.
 *
 * Exposes pure functions for parsing and evaluating TabulaScript source
 * and the types used to describe its AST and runtime environment.
 */

export { parse } from "./parse/index.js";
export { TabulaError } from "./errors.js";
export { defaultKeywords } from "./keywords.js";
export {
  applyOverrides,
  buildOverride,
  dateCondition,
  dateRangeCondition,
  eveCondition,
  holidayCondition,
  weekdayCondition,
  weekdayRangeCondition,
} from "./overrides.js";
export type { OverrideSpec } from "./overrides.js";
export * from "./types.js";
export {
  civilDate,
  daysInMonth,
  isLeapYear,
  toEpochDay,
  fromEpochDay,
  weekday,
  compare,
  equals,
  addDays,
  formatISO,
} from "./civilDate.js";
export { evaluate, resolveCalendars } from "./eval/index.js";
export type { DateRange, DayMap } from "./eval/index.js";
export {
  defaultHolidayCalendar,
  defaultEveCalendar,
  matchesCalendar,
} from "./eval/holidayCalendar.js";
