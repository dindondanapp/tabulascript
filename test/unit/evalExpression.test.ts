import { describe, expect, it } from "vitest";
import { TabulaError } from "../../src/errors.js";
import { WEEKDAY_POS, evalDateExpression } from "../../src/eval/evalExpression.js";
import type { DateExpr, Env } from "../../src/types.js";

const env: Env = {
  timetableBlocks: {},
  infoBlocks: {},
  variables: {
    // Easter 2026 = April 5; Easter 2027 = March 28.
    pasqua: {
      2026: { y: 2026, m: 4, d: 5 },
      2027: { y: 2027, m: 3, d: 28 },
    },
  },
};

describe("WEEKDAY_POS", () => {
  it("maps canonical labels to Mon=0..Sun=6", () => {
    expect(WEEKDAY_POS.mon).toBe(0);
    expect(WEEKDAY_POS.fri).toBe(4);
    expect(WEEKDAY_POS.eve).toBe(5);
    expect(WEEKDAY_POS.hol).toBe(6);
  });
});

describe("evalDateExpression — date leaves", () => {
  it("resolves a fully-qualified date", () => {
    const e: DateExpr = { kind: "date", d: 25, m: 12, y: 2026 };
    expect(evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toEqual({ y: 2026, m: 12, d: 25 });
  });

  it("expands * wildcards from today", () => {
    const e: DateExpr = { kind: "date", d: 1, m: "*", y: "*" };
    expect(evalDateExpression(e, { y: 2026, m: 5, d: 20 }, env)).toEqual({ y: 2026, m: 5, d: 1 });
  });

  it("d == 31 coerces to last day of month", () => {
    const e: DateExpr = { kind: "date", d: 31, m: 2, y: 2026 };
    // Feb 2026 has 28 days
    expect(evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toEqual({ y: 2026, m: 2, d: 28 });
  });

  it("d == 31 in a leap year February", () => {
    const e: DateExpr = { kind: "date", d: 31, m: 2, y: 2024 };
    expect(evalDateExpression(e, { y: 2024, m: 1, d: 1 }, env)).toEqual({ y: 2024, m: 2, d: 29 });
  });

  it("out-of-range d like 30/2 clamps to the last day of the month", () => {
    const e: DateExpr = { kind: "date", d: 30, m: 2, y: 2026 };
    // Feb 2026 has 28 days — clamp to Feb 28, NOT spill to March.
    expect(evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toEqual({ y: 2026, m: 2, d: 28 });
  });

  it("out-of-range d clamps in a leap-year February too", () => {
    const e: DateExpr = { kind: "date", d: 30, m: 2, y: 2024 };
    expect(evalDateExpression(e, { y: 2024, m: 1, d: 1 }, env)).toEqual({ y: 2024, m: 2, d: 29 });
  });

  it("the last-day idiom with wildcard month: 31/* picks last of THIS month", () => {
    const e: DateExpr = { kind: "date", d: 31, m: "*", y: "*" };
    expect(evalDateExpression(e, { y: 2026, m: 4, d: 15 }, env)).toEqual({ y: 2026, m: 4, d: 30 });
  });
});

describe("evalDateExpression — variables", () => {
  it("looks up a variable by today.y", () => {
    const e: DateExpr = { kind: "variable", name: "pasqua" };
    expect(evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toEqual({ y: 2026, m: 4, d: 5 });
    expect(evalDateExpression(e, { y: 2027, m: 1, d: 1 }, env)).toEqual({ y: 2027, m: 3, d: 28 });
  });

  it("throws TabulaError on undefined variable", () => {
    expect(() =>
      evalDateExpression({ kind: "variable", name: "ascensione" }, { y: 2026, m: 1, d: 1 }, env),
    ).toThrow(TabulaError);
  });

  it("treats inherited Object property names as undefined variables", () => {
    // `constructor` resolves on the prototype chain; bracket access alone
    // would surface the Object constructor. Object.hasOwn rejects it.
    expect(() =>
      evalDateExpression({ kind: "variable", name: "constructor" }, { y: 2026, m: 1, d: 1 }, env),
    ).toThrow(/Undefined variable/);
  });

  it("throws TabulaError on missing year", () => {
    expect(() =>
      evalDateExpression({ kind: "variable", name: "pasqua" }, { y: 2099, m: 1, d: 1 }, env),
    ).toThrow(/year 2099/);
  });
});

describe("evalDateExpression — additive operators", () => {
  it("'+' adds days", () => {
    const e: DateExpr = {
      kind: "binop",
      op: "+",
      left: { kind: "variable", name: "pasqua" },
      right: { kind: "days", value: 7 },
    };
    expect(evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toEqual({ y: 2026, m: 4, d: 12 });
  });

  it("'-' subtracts days", () => {
    const e: DateExpr = {
      kind: "binop",
      op: "-",
      left: { kind: "variable", name: "pasqua" },
      right: { kind: "days", value: 7 },
    };
    expect(evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toEqual({ y: 2026, m: 3, d: 29 });
  });

  it("chains left-associatively: (pasqua + 7) - 1", () => {
    const e: DateExpr = {
      kind: "binop",
      op: "-",
      left: {
        kind: "binop",
        op: "+",
        left: { kind: "variable", name: "pasqua" },
        right: { kind: "days", value: 7 },
      },
      right: { kind: "days", value: 1 },
    };
    // 2026-04-05 + 7 - 1 = 2026-04-11
    expect(evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toEqual({ y: 2026, m: 4, d: 11 });
  });

  it("rejects non-days RHS on +", () => {
    const e: DateExpr = {
      kind: "binop",
      op: "+",
      left: { kind: "variable", name: "pasqua" },
      right: { kind: "variable", name: "pasqua" },
    };
    expect(() => evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toThrow(/number of days/);
  });
});

describe("evalDateExpression — comparator operators (> and <)", () => {
  it("mon > 25/12 finds the first Monday on-or-after Dec 25", () => {
    const e: DateExpr = {
      kind: "binop",
      op: ">",
      left: { kind: "weekday", value: "mon" },
      right: { kind: "date", d: 25, m: 12, y: 2026 },
    };
    // Dec 25, 2026 is Friday. First Mon ≥ Dec 25 → Dec 28.
    expect(evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toEqual({ y: 2026, m: 12, d: 28 });
  });

  it("returns the date itself when weekday matches", () => {
    const e: DateExpr = {
      kind: "binop",
      op: ">",
      left: { kind: "weekday", value: "fri" },
      right: { kind: "date", d: 25, m: 12, y: 2026 }, // Friday
    };
    expect(evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toEqual({ y: 2026, m: 12, d: 25 });
  });

  it("hol < pasqua finds Palm Sunday (the Sunday before Easter)", () => {
    const e: DateExpr = {
      kind: "binop",
      op: "<",
      left: { kind: "weekday", value: "hol" },
      right: { kind: "variable", name: "pasqua" },
    };
    // Easter 2026 = Apr 5 (a Sunday). "<" finds the LATEST Sunday strictly
    // not-after-Easter; same Sunday is OK (diff=0). So result = Easter itself.
    expect(evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toEqual({ y: 2026, m: 4, d: 5 });
  });

  it("sat < mon-date finds the previous Saturday", () => {
    const e: DateExpr = {
      kind: "binop",
      op: "<",
      left: { kind: "weekday", value: "eve" }, // canonical eve = Saturday position
      right: { kind: "date", d: 4, m: 5, y: 2026 }, // Monday
    };
    // Mon May 4, 2026 → Saturday before is May 2.
    expect(evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toEqual({ y: 2026, m: 5, d: 2 });
  });

  it("rejects non-weekday LHS on >", () => {
    const e: DateExpr = {
      kind: "binop",
      op: ">",
      left: { kind: "variable", name: "pasqua" },
      right: { kind: "date", d: 25, m: 12, y: 2026 },
    };
    expect(() => evalDateExpression(e, { y: 2026, m: 1, d: 1 }, env)).toThrow(/only a weekday/);
  });
});

describe("evalDateExpression — error cases", () => {
  it("bare weekday outside range/comparator context throws", () => {
    expect(() =>
      evalDateExpression({ kind: "weekday", value: "mon" }, { y: 2026, m: 1, d: 1 }, env),
    ).toThrow(/bare weekday/);
  });

  it("bare days outside arithmetic context throws", () => {
    expect(() =>
      evalDateExpression({ kind: "days", value: 7 }, { y: 2026, m: 1, d: 1 }, env),
    ).toThrow(/bare day count/);
  });
});
