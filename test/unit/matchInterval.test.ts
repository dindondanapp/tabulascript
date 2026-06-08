import { describe, expect, it } from "vitest";
import { defaultEveCalendar, defaultHolidayCalendar } from "../../src/eval/holidayCalendar.js";
import { type ResolvedCalendars, matchInterval } from "../../src/eval/matchInterval.js";
import type { Env, Interval } from "../../src/types.js";

const env: Env = {
  timetableBlocks: {},
  infoBlocks: {},
  variables: {
    pasqua: { 2026: { y: 2026, m: 4, d: 5 } }, // Easter 2026 = Sunday April 5
  },
};

const calendars: ResolvedCalendars = {
  holidays: defaultHolidayCalendar,
  eves: defaultEveCalendar,
};

describe("matchInterval — holiday/eve wildcards", () => {
  it("matches Sundays as holidays", () => {
    const sunday: Interval = { kind: "holiday" };
    expect(matchInterval({ y: 2026, m: 5, d: 24 }, sunday, env, calendars)).toBe(true); // Sun
    expect(matchInterval({ y: 2026, m: 5, d: 25 }, sunday, env, calendars)).toBe(false); // Mon
  });

  it("matches Italian civic holidays", () => {
    const hol: Interval = { kind: "holiday" };
    expect(matchInterval({ y: 2026, m: 1, d: 1 }, hol, env, calendars)).toBe(true);
    expect(matchInterval({ y: 2026, m: 12, d: 25 }, hol, env, calendars)).toBe(true);
    expect(matchInterval({ y: 2026, m: 11, d: 1 }, hol, env, calendars)).toBe(true); // Ognissanti
    expect(matchInterval({ y: 2026, m: 7, d: 4 }, hol, env, calendars)).toBe(false);
  });

  it("matches Saturdays as eves", () => {
    const eve: Interval = { kind: "eve" };
    expect(matchInterval({ y: 2026, m: 5, d: 23 }, eve, env, calendars)).toBe(true); // Sat
    expect(matchInterval({ y: 2026, m: 5, d: 22 }, eve, env, calendars)).toBe(false); // Fri
  });

  it("matches Italian civic eves", () => {
    const eve: Interval = { kind: "eve" };
    expect(matchInterval({ y: 2026, m: 12, d: 24 }, eve, env, calendars)).toBe(true);
    expect(matchInterval({ y: 2026, m: 12, d: 31 }, eve, env, calendars)).toBe(true);
  });
});

describe("matchInterval — weekday ranges", () => {
  const monFri: Interval = {
    kind: "range",
    start: { kind: "weekday", value: "mon" },
    end: { kind: "weekday", value: "fri" },
  };

  it("matches weekdays within the range", () => {
    expect(matchInterval({ y: 2026, m: 5, d: 18 }, monFri, env, calendars)).toBe(true); // Mon
    expect(matchInterval({ y: 2026, m: 5, d: 22 }, monFri, env, calendars)).toBe(true); // Fri
    expect(matchInterval({ y: 2026, m: 5, d: 23 }, monFri, env, calendars)).toBe(false); // Sat
    expect(matchInterval({ y: 2026, m: 5, d: 24 }, monFri, env, calendars)).toBe(false); // Sun
  });

  it("handles single-weekday point intervals", () => {
    const sat: Interval = {
      kind: "range",
      start: { kind: "weekday", value: "eve" },
      end: { kind: "weekday", value: "eve" },
    };
    expect(matchInterval({ y: 2026, m: 5, d: 23 }, sat, env, calendars)).toBe(true);
    expect(matchInterval({ y: 2026, m: 5, d: 24 }, sat, env, calendars)).toBe(false);
  });
});

describe("matchInterval — date ranges", () => {
  it("matches inclusively within a same-year range", () => {
    const summer: Interval = {
      kind: "range",
      start: { kind: "date", d: 15, m: 6, y: "*" },
      end: { kind: "date", d: 15, m: 9, y: "*" },
    };
    expect(matchInterval({ y: 2026, m: 6, d: 15 }, summer, env, calendars)).toBe(true);
    expect(matchInterval({ y: 2026, m: 8, d: 1 }, summer, env, calendars)).toBe(true);
    expect(matchInterval({ y: 2026, m: 9, d: 15 }, summer, env, calendars)).toBe(true);
    expect(matchInterval({ y: 2026, m: 9, d: 16 }, summer, env, calendars)).toBe(false);
  });

  it("handles year-crossing wrap-around intervals like 25/12-6/1", () => {
    const yuletide: Interval = {
      kind: "range",
      start: { kind: "date", d: 25, m: 12, y: "*" },
      end: { kind: "date", d: 6, m: 1, y: "*" },
    };
    expect(matchInterval({ y: 2026, m: 12, d: 30 }, yuletide, env, calendars)).toBe(true);
    expect(matchInterval({ y: 2027, m: 1, d: 3 }, yuletide, env, calendars)).toBe(true);
    expect(matchInterval({ y: 2026, m: 7, d: 1 }, yuletide, env, calendars)).toBe(false);
  });

  it("matches a single calendar date (start === end)", () => {
    const xmas: Interval = {
      kind: "range",
      start: { kind: "date", d: 25, m: 12, y: "*" },
      end: { kind: "date", d: 25, m: 12, y: "*" },
    };
    expect(matchInterval({ y: 2026, m: 12, d: 25 }, xmas, env, calendars)).toBe(true);
    expect(matchInterval({ y: 2026, m: 12, d: 24 }, xmas, env, calendars)).toBe(false);
  });

  it("matches a variable-derived range (Lent: pasqua - 42 to pasqua - 2)", () => {
    const lent: Interval = {
      kind: "range",
      start: {
        kind: "binop",
        op: "-",
        left: { kind: "variable", name: "pasqua" },
        right: { kind: "days", value: 42 },
      },
      end: {
        kind: "binop",
        op: "-",
        left: { kind: "variable", name: "pasqua" },
        right: { kind: "days", value: 2 },
      },
    };
    // Easter 2026 = Apr 5. Lent: Feb 22 → Apr 3.
    expect(matchInterval({ y: 2026, m: 3, d: 1 }, lent, env, calendars)).toBe(true);
    expect(matchInterval({ y: 2026, m: 4, d: 4 }, lent, env, calendars)).toBe(false);
  });
});
