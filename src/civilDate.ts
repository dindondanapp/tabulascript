/**
 * A proleptic Gregorian civil date: a calendar date with no associated time of
 * day and no timezone. TabulaScript performs all date arithmetic on this type
 * deliberately, to avoid the timezone and DST hazards that arise from using
 * the JS `Date` built-in.
 *
 * Epoch-day conversion uses Howard Hinnant's algorithm:
 *   http://howardhinnant.github.io/date_algorithms.html
 * Day 0 is 1970-01-01 (a Thursday).
 */

export interface CivilDate {
  readonly y: number;
  readonly m: number; // 1..12
  readonly d: number; // 1..daysInMonth(y, m)
}

/** Canonical weekday index: 0 = Monday, …, 6 = Sunday. Matches TabulaScript's
 *  AST canonical weekday order (`mon` first, `hol` last). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Construct a CivilDate, validating ranges. Throws RangeError on invalid input. */
export function civilDate(y: number, m: number, d: number): CivilDate {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    throw new RangeError(`CivilDate components must be integers: got y=${y} m=${m} d=${d}`);
  }
  if (m < 1 || m > 12) {
    throw new RangeError(`CivilDate month out of range: ${m}`);
  }
  const dim = daysInMonth(y, m);
  if (d < 1 || d > dim) {
    throw new RangeError(`CivilDate day out of range for ${y}-${m}: got ${d} (max ${dim})`);
  }
  return { y, m, d };
}

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

const DAYS_IN_MONTH_COMMON: readonly number[] = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function daysInMonth(y: number, m: number): number {
  if (m < 1 || m > 12) {
    throw new RangeError(`Month out of range: ${m}`);
  }
  if (m === 2 && isLeapYear(y)) return 29;
  // Safe: m is 1..12 and the table has 12 entries.
  return DAYS_IN_MONTH_COMMON[m - 1] as number;
}

/** Days since 1970-01-01 (Thursday). Negative for dates before the epoch. */
export function toEpochDay(date: CivilDate): number {
  // Hinnant: shift Jan/Feb into the previous year so March is month 0 of "era year".
  const y = date.y - (date.m <= 2 ? 1 : 0);
  const era = Math.floor((y >= 0 ? y : y - 399) / 400);
  const yoe = y - era * 400; // [0, 399]
  const monthShifted = date.m > 2 ? date.m - 3 : date.m + 9; // [0, 11]
  const doy = Math.floor((153 * monthShifted + 2) / 5) + date.d - 1; // [0, 365]
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy; // [0, 146096]
  return era * 146097 + doe - 719468;
}

export function fromEpochDay(n: number): CivilDate {
  if (!Number.isInteger(n)) {
    throw new RangeError(`Epoch day must be an integer: got ${n}`);
  }
  const z = n + 719468;
  const era = Math.floor((z >= 0 ? z : z - 146096) / 146097);
  const doe = z - era * 146097; // [0, 146096]
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  ); // [0, 399]
  const y0 = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153); // [0, 11]
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1; // [1, 31]
  const m = mp < 10 ? mp + 3 : mp - 9; // [1, 12]
  const y = y0 + (m <= 2 ? 1 : 0);
  return { y, m, d };
}

/** Mon=0 … Sun=6. 1970-01-01 was Thursday (=3). */
export function weekday(date: CivilDate): Weekday {
  const ed = toEpochDay(date);
  // ((ed + 3) mod 7) with positive modulo
  const w = (((ed + 3) % 7) + 7) % 7;
  return w as Weekday;
}

export function compare(a: CivilDate, b: CivilDate): -1 | 0 | 1 {
  if (a.y !== b.y) return a.y < b.y ? -1 : 1;
  if (a.m !== b.m) return a.m < b.m ? -1 : 1;
  if (a.d !== b.d) return a.d < b.d ? -1 : 1;
  return 0;
}

export function equals(a: CivilDate, b: CivilDate): boolean {
  return a.y === b.y && a.m === b.m && a.d === b.d;
}

export function addDays(date: CivilDate, n: number): CivilDate {
  if (!Number.isInteger(n)) {
    throw new RangeError(`addDays requires an integer: got ${n}`);
  }
  return fromEpochDay(toEpochDay(date) + n);
}

/** ISO-style "YYYY-MM-DD". Matches the keys used by the evaluator's output map. */
export function formatISO(date: CivilDate): string {
  const y = date.y.toString().padStart(4, "0");
  const m = date.m.toString().padStart(2, "0");
  const d = date.d.toString().padStart(2, "0");
  return `${y}-${m}-${d}`;
}
