import { describe, expect, it } from "vitest";
import {
  addDays,
  civilDate,
  compare,
  daysInMonth,
  equals,
  formatISO,
  fromEpochDay,
  isLeapYear,
  toEpochDay,
  weekday,
} from "../../src/civilDate.js";

describe("isLeapYear", () => {
  it("identifies common leap years", () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(2400)).toBe(true);
  });
  it("rejects century-non-400 years", () => {
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2100)).toBe(false);
  });
  it("rejects non-multiples of 4", () => {
    expect(isLeapYear(2025)).toBe(false);
    expect(isLeapYear(2026)).toBe(false);
  });
});

describe("daysInMonth", () => {
  it("handles the standard months", () => {
    expect(daysInMonth(2026, 1)).toBe(31);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);
  });
  it("February respects leap-year rules", () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2025, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2100, 2)).toBe(28);
  });
  it("throws on out-of-range months", () => {
    expect(() => daysInMonth(2026, 0)).toThrow(RangeError);
    expect(() => daysInMonth(2026, 13)).toThrow(RangeError);
  });
});

describe("civilDate constructor", () => {
  it("accepts valid dates", () => {
    expect(civilDate(2026, 5, 20)).toEqual({ y: 2026, m: 5, d: 20 });
  });
  it("accepts Feb 29 in leap years", () => {
    expect(civilDate(2024, 2, 29)).toEqual({ y: 2024, m: 2, d: 29 });
  });
  it("rejects Feb 29 in non-leap years", () => {
    expect(() => civilDate(2025, 2, 29)).toThrow(RangeError);
  });
  it("rejects out-of-range components", () => {
    expect(() => civilDate(2026, 13, 1)).toThrow(RangeError);
    expect(() => civilDate(2026, 5, 0)).toThrow(RangeError);
    expect(() => civilDate(2026, 5, 32)).toThrow(RangeError);
  });
  it("rejects non-integers", () => {
    expect(() => civilDate(2026.5, 5, 20)).toThrow(RangeError);
    expect(() => civilDate(2026, 5, 20.5)).toThrow(RangeError);
  });
});

describe("epoch-day round-trip", () => {
  // The epoch itself.
  it("places day 0 at 1970-01-01", () => {
    expect(toEpochDay({ y: 1970, m: 1, d: 1 })).toBe(0);
    expect(fromEpochDay(0)).toEqual({ y: 1970, m: 1, d: 1 });
  });

  // A scattered sample including pre-epoch, leap-day, and far-future dates.
  const samples = [
    { y: 1, m: 1, d: 1 },
    { y: 1582, m: 10, d: 15 }, // Gregorian start (proleptic before this)
    { y: 1969, m: 12, d: 31 },
    { y: 1970, m: 1, d: 1 },
    { y: 1970, m: 1, d: 2 },
    { y: 1999, m: 12, d: 31 },
    { y: 2000, m: 1, d: 1 },
    { y: 2000, m: 2, d: 29 },
    { y: 2024, m: 2, d: 29 },
    { y: 2026, m: 5, d: 20 },
    { y: 2100, m: 2, d: 28 },
    { y: 2400, m: 2, d: 29 },
    { y: 9999, m: 12, d: 31 },
  ];

  it.each(samples)("round-trips $y-$m-$d", (date) => {
    const ed = toEpochDay(date);
    expect(fromEpochDay(ed)).toEqual(date);
  });

  it("epoch-day is monotonic across consecutive days", () => {
    let prev = toEpochDay({ y: 1900, m: 1, d: 1 });
    for (let i = 0; i < 365 * 10; i++) {
      const next = toEpochDay(fromEpochDay(prev + 1));
      expect(next).toBe(prev + 1);
      prev = next;
    }
  });

  it("rejects non-integer epoch days", () => {
    expect(() => fromEpochDay(1.5)).toThrow(RangeError);
  });
});

describe("weekday", () => {
  // Mon=0, …, Sun=6.
  it("identifies 1970-01-01 as Thursday", () => {
    expect(weekday({ y: 1970, m: 1, d: 1 })).toBe(3);
  });
  it("identifies known anchor dates", () => {
    expect(weekday({ y: 2000, m: 1, d: 1 })).toBe(5); // Sat
    expect(weekday({ y: 2026, m: 5, d: 20 })).toBe(2); // Wed
    expect(weekday({ y: 2026, m: 12, d: 25 })).toBe(4); // Fri
    expect(weekday({ y: 2024, m: 2, d: 29 })).toBe(3); // Thu
  });
  it("cycles every 7 days", () => {
    const base = { y: 2026, m: 1, d: 1 };
    const w0 = weekday(base);
    for (let i = 1; i <= 14; i++) {
      expect(weekday(addDays(base, i))).toBe(((w0 + i) % 7) as ReturnType<typeof weekday>);
    }
  });
});

describe("compare", () => {
  it("orders dates lexicographically", () => {
    expect(compare({ y: 2026, m: 1, d: 1 }, { y: 2026, m: 1, d: 2 })).toBe(-1);
    expect(compare({ y: 2026, m: 1, d: 2 }, { y: 2026, m: 1, d: 1 })).toBe(1);
    expect(compare({ y: 2025, m: 12, d: 31 }, { y: 2026, m: 1, d: 1 })).toBe(-1);
    expect(compare({ y: 2026, m: 1, d: 1 }, { y: 2026, m: 1, d: 1 })).toBe(0);
  });
});

describe("equals", () => {
  it("compares by components", () => {
    expect(equals({ y: 2026, m: 5, d: 20 }, { y: 2026, m: 5, d: 20 })).toBe(true);
    expect(equals({ y: 2026, m: 5, d: 20 }, { y: 2026, m: 5, d: 21 })).toBe(false);
  });
});

describe("addDays", () => {
  it("crosses month boundaries", () => {
    expect(addDays({ y: 2026, m: 1, d: 31 }, 1)).toEqual({ y: 2026, m: 2, d: 1 });
    expect(addDays({ y: 2026, m: 2, d: 1 }, -1)).toEqual({ y: 2026, m: 1, d: 31 });
  });
  it("crosses year boundaries", () => {
    expect(addDays({ y: 2025, m: 12, d: 31 }, 1)).toEqual({ y: 2026, m: 1, d: 1 });
    expect(addDays({ y: 2026, m: 1, d: 1 }, -1)).toEqual({ y: 2025, m: 12, d: 31 });
  });
  it("crosses Feb 29 in leap years", () => {
    expect(addDays({ y: 2024, m: 2, d: 28 }, 1)).toEqual({ y: 2024, m: 2, d: 29 });
    expect(addDays({ y: 2024, m: 2, d: 29 }, 1)).toEqual({ y: 2024, m: 3, d: 1 });
    expect(addDays({ y: 2025, m: 2, d: 28 }, 1)).toEqual({ y: 2025, m: 3, d: 1 });
  });
  it("handles large offsets", () => {
    const base = { y: 2026, m: 1, d: 1 };
    expect(addDays(base, 365)).toEqual({ y: 2027, m: 1, d: 1 });
    expect(addDays({ y: 2024, m: 1, d: 1 }, 366)).toEqual({ y: 2025, m: 1, d: 1 }); // leap year
  });
  it("rejects non-integer offsets", () => {
    expect(() => addDays({ y: 2026, m: 5, d: 20 }, 1.5)).toThrow(RangeError);
  });
});

describe("formatISO", () => {
  it("zero-pads month and day", () => {
    expect(formatISO({ y: 2026, m: 5, d: 20 })).toBe("2026-05-20");
    expect(formatISO({ y: 2026, m: 1, d: 1 })).toBe("2026-01-01");
    expect(formatISO({ y: 2026, m: 12, d: 31 })).toBe("2026-12-31");
  });
  it("zero-pads year to 4 digits for positive years below 1000", () => {
    expect(formatISO({ y: 1, m: 1, d: 1 })).toBe("0001-01-01");
  });
});
