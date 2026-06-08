import { describe, expect, it } from "vitest";
import {
  applyOverrides,
  buildOverride,
  dateRangeCondition,
  eveCondition,
  holidayCondition,
  weekdayCondition,
  weekdayRangeCondition,
} from "../../src/overrides.js";
import { parse } from "../../src/parse/index.js";
import type { Env } from "../../src/types.js";

const env: Env = {
  timetableBlocks: {
    1: { names: ["Messe"], interval: false },
    2: { names: ["Confessioni"], interval: true },
  },
  infoBlocks: {},
  variables: {},
};

describe("condition helpers", () => {
  it("dateRangeCondition produces a single range interval", () => {
    const c = dateRangeCondition({ y: 2026, m: 2, d: 18 }, { y: 2026, m: 4, d: 3 });
    expect(c).toEqual([
      {
        kind: "range",
        start: { kind: "date", d: 18, m: 2, y: 2026 },
        end: { kind: "date", d: 3, m: 4, y: 2026 },
      },
    ]);
  });

  it("weekdayCondition is a point range over the weekday axis", () => {
    const c = weekdayCondition("fri");
    expect(c).toEqual([
      {
        kind: "range",
        start: { kind: "weekday", value: "fri" },
        end: { kind: "weekday", value: "fri" },
      },
    ]);
  });

  it("weekdayRangeCondition spans a range", () => {
    const c = weekdayRangeCondition("mon", "fri");
    expect(c).toEqual([
      {
        kind: "range",
        start: { kind: "weekday", value: "mon" },
        end: { kind: "weekday", value: "fri" },
      },
    ]);
  });

  it("holidayCondition and eveCondition produce wildcard intervals", () => {
    expect(holidayCondition()).toEqual([{ kind: "holiday" }]);
    expect(eveCondition()).toEqual([{ kind: "eve" }]);
  });
});

describe("buildOverride", () => {
  it("reproduces the Ambrosian-Lent suspension shape", () => {
    // The canonical use case: suspend Messe (type 1) on Fridays during Lent.
    const ambrosian = buildOverride({
      typeId: 1,
      conditions: [
        dateRangeCondition({ y: 2026, m: 2, d: 18 }, { y: 2026, m: 4, d: 3 }),
        weekdayCondition("fri"),
      ],
      times: [],
    });

    expect(Object.keys(ambrosian)).toEqual(["1"]);
    expect(ambrosian[1]).toHaveLength(1);
    const c = ambrosian[1]?.[0];
    expect(c?.source).toBe("override");
    expect(c?.line).toBeNull();
    expect(c?.times).toEqual([]);
    expect(c?.conditions).toHaveLength(2);
  });

  it("groups multiple specs by typeId", () => {
    const out = buildOverride(
      { typeId: 1, conditions: [holidayCondition()], times: [] },
      { typeId: 1, conditions: [eveCondition()], times: [] },
      { typeId: 2, conditions: [weekdayCondition("fri")], times: [] },
    );
    expect(out[1]).toHaveLength(2);
    expect(out[2]).toHaveLength(1);
  });
});

describe("applyOverrides", () => {
  it("appends override cases AFTER user cases (last-matching-case-wins)", () => {
    const ast = parse("Messe:\nmon-fri: 18:00\n", env);
    expect(ast.structure[1]).toHaveLength(1);

    const overrides = buildOverride({
      typeId: 1,
      conditions: [weekdayCondition("fri")],
      times: [],
    });
    const merged = applyOverrides(ast, overrides);

    expect(merged.structure[1]).toHaveLength(2);
    // User case first, override second:
    expect(merged.structure[1]?.[0]?.source).toBeUndefined();
    expect(merged.structure[1]?.[1]?.source).toBe("override");
  });

  it("creates the typeId entry if it didn't exist in the AST", () => {
    const ast = parse("Messe:\nmon: 18:00\n", env);
    expect(ast.structure[2]).toBeUndefined();
    const overrides = buildOverride({
      typeId: 2,
      conditions: [holidayCondition()],
      times: [{ start: "20:00", end: null, flag: false, note: "" }],
    });
    const merged = applyOverrides(ast, overrides);
    expect(merged.structure[2]).toHaveLength(1);
  });

  it("does not mutate the original AST", () => {
    const ast = parse("Messe:\nmon: 18:00\n", env);
    const original = JSON.parse(JSON.stringify(ast)) as typeof ast;
    applyOverrides(
      ast,
      buildOverride({
        typeId: 1,
        conditions: [weekdayCondition("fri")],
        times: [],
      }),
    );
    expect(ast).toEqual(original);
  });

  it("rejects non-numeric typeIds in the override record", () => {
    const ast = parse("Messe:\nmon: 18:00\n", env);
    expect(() => applyOverrides(ast, { "not-a-number": [] } as Record<number, never>)).toThrow();
  });
});
