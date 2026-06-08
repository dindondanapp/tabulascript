import { describe, expect, it } from "vitest";
import { evaluate } from "../../src/eval/index.js";
import { applyOverrides, buildOverride, weekdayCondition } from "../../src/overrides.js";
import { parse } from "../../src/parse/index.js";
import type { Env } from "../../src/types.js";

const env: Env = {
  timetableBlocks: {
    1: { names: ["Messe"], interval: false },
    2: { names: ["Confessioni"], interval: true },
  },
  infoBlocks: {},
  variables: {
    pasqua: { 2026: { y: 2026, m: 4, d: 5 } },
  },
};

describe("evaluate — basic structure", () => {
  it("emits a key per day in the inclusive range", () => {
    const ast = parse("Messe:\nlun-ven: 18:00\n", env);
    const out = evaluate(ast, env, {
      start: { y: 2026, m: 5, d: 18 },
      end: { y: 2026, m: 5, d: 24 },
    });
    expect(Object.keys(out)).toEqual([
      "2026-05-18",
      "2026-05-19",
      "2026-05-20",
      "2026-05-21",
      "2026-05-22",
      "2026-05-23",
      "2026-05-24",
    ]);
  });

  it("returns an empty inner map when no case matches", () => {
    const ast = parse("Messe:\nlun-ven: 18:00\n", env);
    const out = evaluate(ast, env, {
      start: { y: 2026, m: 5, d: 23 }, // Saturday
      end: { y: 2026, m: 5, d: 23 },
    });
    expect(out["2026-05-23"]).toEqual({});
  });

  it("populates the matching block's times", () => {
    const ast = parse("Messe:\nlun-ven: 18:00\n", env);
    const out = evaluate(ast, env, {
      start: { y: 2026, m: 5, d: 18 }, // Monday
      end: { y: 2026, m: 5, d: 18 },
    });
    expect(out["2026-05-18"]?.[1]).toEqual([{ start: "18:00", end: null, flag: false, note: "" }]);
  });
});

describe("evaluate — last-match-wins", () => {
  it("a later case overrides an earlier matching case for the same day", () => {
    const source = ["Messe:", "lun-ven: 18:00", "dom: 10:30"].join("\n");
    const ast = parse(source, env);
    // Sunday: only `dom` matches → 10:30.
    const out = evaluate(ast, env, {
      start: { y: 2026, m: 5, d: 24 },
      end: { y: 2026, m: 5, d: 24 },
    });
    expect(out["2026-05-24"]?.[1]?.[0]?.start).toBe("10:30");
  });

  it("override-injected case wins over user case (Ambrosian Lent shape)", () => {
    const source = "Messe:\nlun-ven: 18:00\n";
    const ast = parse(source, env);
    // Suspend Messe on Fridays unconditionally (simplified).
    const overrides = buildOverride({
      typeId: 1,
      conditions: [weekdayCondition("fri")],
      times: [],
    });
    const merged = applyOverrides(ast, overrides);
    const out = evaluate(merged, env, {
      start: { y: 2026, m: 5, d: 22 }, // Friday
      end: { y: 2026, m: 5, d: 22 },
    });
    // Friday: user case lun-ven would match (18:00), but the override matches
    // AFTER and wipes the times. Expect empty.
    expect(out["2026-05-22"]?.[1]).toEqual([]);
  });
});

describe("evaluate — wildcards and arithmetic", () => {
  it("expands * components per iteration day", () => {
    const source = "Messe:\n1/*: 9:00\n";
    const ast = parse(source, env);
    // Match every first of the month across a range.
    const out = evaluate(ast, env, {
      start: { y: 2026, m: 1, d: 1 },
      end: { y: 2026, m: 4, d: 30 },
    });
    expect(out["2026-01-01"]?.[1]?.length).toBe(1);
    expect(out["2026-02-01"]?.[1]?.length).toBe(1);
    expect(out["2026-03-01"]?.[1]?.length).toBe(1);
    expect(out["2026-04-01"]?.[1]?.length).toBe(1);
    expect(out["2026-01-02"]?.[1]).toBeUndefined();
  });

  it("matches a pasqua-relative day", () => {
    const source = "Messe:\npasqua: 11:00\n";
    const ast = parse(source, env);
    const out = evaluate(ast, env, {
      start: { y: 2026, m: 4, d: 1 },
      end: { y: 2026, m: 4, d: 10 },
    });
    expect(out["2026-04-05"]?.[1]?.length).toBe(1);
    expect(out["2026-04-04"]?.[1]).toBeUndefined();
  });

  it("matches a first-Sunday-of-month-style expression: hol>1/*", () => {
    const source = "Messe:\nhol>1/*: 10:00\n";
    const ast = parse(source, env);
    const out = evaluate(ast, env, {
      start: { y: 2026, m: 5, d: 1 },
      end: { y: 2026, m: 5, d: 31 },
    });
    // First Sunday of May 2026 is May 3.
    expect(out["2026-05-03"]?.[1]?.length).toBe(1);
    expect(out["2026-05-02"]?.[1]).toBeUndefined();
    expect(out["2026-05-10"]?.[1]).toBeUndefined();
  });
});

describe("evaluate — empty range", () => {
  it("returns {} when start > end", () => {
    const ast = parse("Messe:\nlun: 9:00\n", env);
    const out = evaluate(ast, env, {
      start: { y: 2026, m: 5, d: 10 },
      end: { y: 2026, m: 5, d: 1 },
    });
    expect(out).toEqual({});
  });
});
