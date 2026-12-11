import { describe, expect, it } from "vitest";
import { TabulaError } from "../../src/errors.js";
import { parse } from "../../src/parse/index.js";
import type { Env } from "../../src/types.js";

/**
 * End-to-end smoke tests for the parser. These cover representative
 * shapes — block detection, info lines, weekday aliases, ranges,
 * holiday/eve specials, expressions with operators, variable references,
 * and the collision check.
 *
 * Full corpus-level fidelity is exercised by test/conformance/corpus.test.ts.
 */

const envFixture: Env = {
  timetableBlocks: {
    1: { names: ["Messe", "Masses", "Misas"], interval: false },
    2: { names: ["Confessioni", "Confessions"], interval: true },
  },
  infoBlocks: {
    1: { names: ["telefono", "phone"] },
    2: { names: ["sito web", "website"] },
    3: { names: ["pagina orari", "schedule page"] },
  },
  variables: {
    pasqua: { 2026: { y: 2026, m: 4, d: 5 } },
  },
};

describe("parse — happy paths", () => {
  it("parses a typical editor default template", () => {
    const source = [
      "#telefono: 0123-456",
      "#sito web: example.org",
      "#pagina orari: ",
      "",
      "Messe:",
      "lun-ven: 18:00",
      "sab: 17:00",
      "dom: 8:00, 10:30",
    ].join("\n");

    const ast = parse(source, envFixture);

    expect(ast.version).toBe(1);
    expect(ast.info).toHaveLength(3);
    expect(ast.info[0]).toMatchObject({ infoId: 1, value: "0123-456" });
    expect(ast.info[1]).toMatchObject({ infoId: 2, value: "example.org" });
    expect(ast.info[2]).toMatchObject({ infoId: 3, value: "" });

    expect(Object.keys(ast.structure)).toEqual(["1"]);
    expect(ast.structure[1]).toHaveLength(3);

    // First case: mon-fri range, single time 18:00.
    const lunVen = ast.structure[1]?.[0];
    expect(lunVen?.conditions).toHaveLength(1);
    expect(lunVen?.conditions[0]).toEqual([
      {
        kind: "range",
        start: { kind: "weekday", value: "mon" },
        end: { kind: "weekday", value: "fri" },
      },
    ]);
    expect(lunVen?.times).toEqual([{ start: "18:00", end: null, flag: false, note: "" }]);

    // Third case: dom (holiday special) → eve/hol wildcards.
    const dom = ast.structure[1]?.[2];
    expect(dom?.conditions[0]).toEqual([{ kind: "holiday" }]);
    expect(dom?.times).toEqual([
      { start: "08:00", end: null, flag: false, note: "" },
      { start: "10:30", end: null, flag: false, note: "" },
    ]);
  });

  it("recognises localised block labels (Italian + English) via env", () => {
    const ast = parse("Masses:\nmon: 9:00\n", envFixture);
    expect(Object.keys(ast.structure)).toEqual(["1"]);
  });

  it("supports the !-suffix as a weekday-only Sunday", () => {
    // `dom!` resolves to weekday "hol", not holiday-special. So the
    // condition becomes a point range over hol, not a holiday wildcard.
    const ast = parse("Messe:\ndom!: 8:00\n", envFixture);
    expect(ast.structure[1]?.[0]?.conditions[0]).toEqual([
      {
        kind: "range",
        start: { kind: "weekday", value: "hol" },
        end: { kind: "weekday", value: "hol" },
      },
    ]);
  });

  it("parses date-arithmetic expressions left-associatively", () => {
    // pasqua + 7 - 1 — left associative: ((pasqua + 7) - 1)
    const ast = parse("Messe:\npasqua+7-1: 9:00\n", envFixture);
    const cond = ast.structure[1]?.[0]?.conditions[0]?.[0];
    expect(cond).toEqual({
      kind: "range",
      start: {
        kind: "binop",
        op: "-",
        left: {
          kind: "binop",
          op: "+",
          left: { kind: "variable", name: "pasqua" },
          right: { kind: "days", value: 7 },
        },
        right: { kind: "days", value: 1 },
      },
      end: expect.anything(),
    });
    // start === end (point interval — single operand)? No, the operator
    // makes it a single expression; start equals end because there's no '-'.
    const intervalCond = ast.structure[1]?.[0]?.conditions[0]?.[0] as {
      kind: "range";
      start: unknown;
      end: unknown;
    };
    expect(intervalCond.start).toEqual(intervalCond.end);
  });

  it("disambiguates '-' as subtraction vs. range separator by lookahead", () => {
    // A '-' followed by a bare integer is subtraction; any other top-level '-'
    // is the range separator. So `pasqua-42-pasqua-2` is the range
    // [pasqua-42, pasqua-2], not a chain of subtractions.
    const ast = parse("Messe:\npasqua-42-pasqua-2: 9:00\n", envFixture);
    expect(ast.structure[1]?.[0]?.conditions[0]?.[0]).toEqual({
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
    });
  });

  it("keeps a range whose endpoint carries a '+' offset", () => {
    // First '-' is followed by `pasqua` (not an integer) → range separator:
    // [pasqua, pasqua+6].
    const ast = parse("Messe:\npasqua-pasqua+6: 9:00\n", envFixture);
    expect(ast.structure[1]?.[0]?.conditions[0]?.[0]).toEqual({
      kind: "range",
      start: { kind: "variable", name: "pasqua" },
      end: {
        kind: "binop",
        op: "+",
        left: { kind: "variable", name: "pasqua" },
        right: { kind: "days", value: 6 },
      },
    });
  });

  it("treats a tight numeric '-' as a date range", () => {
    const ast = parse("Messe:\n25/12-6/1: 9:00\n", envFixture);
    expect(ast.structure[1]?.[0]?.conditions[0]?.[0]).toEqual({
      kind: "range",
      start: { kind: "date", d: 25, m: 12, y: "*" },
      end: { kind: "date", d: 6, m: 1, y: "*" },
    });
  });

  it("parses time intervals when allowed by the block type", () => {
    const ast = parse("Confessioni:\nsab: 16:00-17:30 [confessore]\n", envFixture);
    expect(ast.structure[2]?.[0]?.times).toEqual([
      { start: "16:00", end: "17:30", flag: false, note: "confessore" },
    ]);
  });

  it("preserves the flag * and the [note] payload", () => {
    const ast = parse("Messe:\nlun: 18:00* [festa]\n", envFixture);
    expect(ast.structure[1]?.[0]?.times).toEqual([
      { start: "18:00", end: null, flag: true, note: "festa" },
    ]);
  });

  it("keeps commas inside a [note] as part of the note", () => {
    const ast = parse("Messe:\nlun: 9:00 [coro, organo], 18:00* [a, b, c], 20:00\n", envFixture);
    expect(ast.structure[1]?.[0]?.times).toEqual([
      { start: "09:00", end: null, flag: false, note: "coro, organo" },
      { start: "18:00", end: null, flag: true, note: "a, b, c" },
      { start: "20:00", end: null, flag: false, note: "" },
    ]);
  });

  it("accepts whitespace around notes and an empty note", () => {
    const ast = parse("Messe:\nlun: 9:00[a,b] , 10:00 [] ,11:00\n", envFixture);
    expect(ast.structure[1]?.[0]?.times).toEqual([
      { start: "09:00", end: null, flag: false, note: "a,b" },
      { start: "10:00", end: null, flag: false, note: "" },
      { start: "11:00", end: null, flag: false, note: "" },
    ]);
  });

  it("keeps commas inside a [note] on an interval slot", () => {
    const ast = parse("Confessioni:\nsab: 16:00-17:30 [don Marco, don Luca]\n", envFixture);
    expect(ast.structure[2]?.[0]?.times).toEqual([
      { start: "16:00", end: "17:30", flag: false, note: "don Marco, don Luca" },
    ]);
  });

  it('returns no times for the "-" empty leaf', () => {
    const ast = parse("Messe:\nlun: -\n", envFixture);
    expect(ast.structure[1]?.[0]?.times).toEqual([]);
  });

  it("flattens nested case-tree indentation into AND-chains", () => {
    const source = ["Messe:", "lun-ven:", "\t1/12-31/12: 19:00"].join("\n");
    const ast = parse(source, envFixture);
    expect(ast.structure[1]).toHaveLength(1);
    expect(ast.structure[1]?.[0]?.conditions).toHaveLength(2);
  });
});

describe("parse — errors", () => {
  it("raises TabulaError with line on undefined variable", () => {
    expect.assertions(2);
    try {
      parse("Messe:\nunknownvar: 9:00\n", envFixture);
    } catch (e) {
      expect(e).toBeInstanceOf(TabulaError);
      expect((e as TabulaError).line).toBe(2);
    }
  });

  it("rejects variable names colliding with keyword aliases at the env edge", () => {
    // `lun` is the Italian Monday alias. Rather than silently shadowing the
    // weekday, naming a variable `lun` is rejected at the env edge.
    const env: Env = {
      ...envFixture,
      variables: {
        // biome-ignore lint/style/noNonNullAssertion: fixture variable exists
        pasqua: envFixture.variables.pasqua!,
        lun: { 2026: { y: 2026, m: 1, d: 1 } },
      },
    };
    expect.assertions(3);
    try {
      // Source content is irrelevant — the env-edge check runs first.
      parse("Messe:\nmon: 9:00\n", env);
    } catch (e) {
      expect(e).toBeInstanceOf(TabulaError);
      expect((e as TabulaError).message).toMatch(/collides with keyword alias/);
      // Env-edge errors are not associated with a source line.
      expect((e as TabulaError).line).toBeUndefined();
    }
  });

  it("rejects time intervals on blocks where allow_interval is false", () => {
    expect.assertions(2);
    try {
      parse("Messe:\nlun: 16:00-17:00\n", envFixture);
    } catch (e) {
      expect(e).toBeInstanceOf(TabulaError);
      expect((e as TabulaError).message).toMatch(/single times/);
    }
  });

  it.each([
    ["Messe:\nlun: 9:00 [coro, organo\n", /Unclosed \[/],
    ["Messe:\nlun: 9:00 coro], 10:00\n", /Unmatched \]/],
    ["Messe:\nlun: 9:00 [a [b]]\n", /Nested \[/],
    ["Messe:\nlun: 9:00 [a]]\n", /Unmatched \]/],
    ["Messe:\nlun: 9:00 [a] [b]\n", /Only one \[note\]/],
    ["Messe:\nlun: 9:00 [a], 10:00 [b] [c]\n", /Only one \[note\]/],
    ["Messe:\nlun: 9:00 [a]*\n", /Unexpected text after \[note\]/],
    ["Messe:\nlun: 9:00 []in alternanza]\n", /Unexpected text after \[note\]/],
  ])("rejects malformed note brackets in %j", (source, message) => {
    expect.assertions(3);
    try {
      parse(source, envFixture);
    } catch (e) {
      expect(e).toBeInstanceOf(TabulaError);
      expect((e as TabulaError).message).toMatch(message);
      expect((e as TabulaError).line).toBe(2);
    }
  });

  it("rejects skipped indent levels", () => {
    expect.assertions(2);
    try {
      parse("Messe:\nlun:\n\t\t1/12: 9:00\n", envFixture);
    } catch (e) {
      expect(e).toBeInstanceOf(TabulaError);
      expect((e as TabulaError).line).toBe(3);
    }
  });

  it("rejects unrecognised info-block labels", () => {
    expect.assertions(2);
    try {
      parse("#totallybogus: x\n", envFixture);
    } catch (e) {
      expect(e).toBeInstanceOf(TabulaError);
      expect((e as TabulaError).message).toMatch(/Unrecognized info block/);
    }
  });

  it("rejects deeply nested parentheses with TabulaError, not a stack overflow", () => {
    // Without a depth cap, ~thousands of nested parens overflow the call
    // stack (uncaught RangeError). The parser must reject this cleanly.
    const deep = `${"(".repeat(5000)}pasqua${")".repeat(5000)}`;
    expect.assertions(2);
    try {
      parse(`Messe:\n${deep}: 9:00\n`, envFixture);
    } catch (e) {
      expect(e).toBeInstanceOf(TabulaError);
      expect((e as TabulaError).message).toMatch(/nesting too deep/);
    }
  });

  it("treats inherited Object property names as unknown variables, not declared ones", () => {
    // `constructor` is reachable via the prototype chain; `in` would accept
    // it. With Object.hasOwn it must be rejected as an unknown variable.
    expect.assertions(2);
    try {
      parse("Messe:\nconstructor: 9:00\n", envFixture);
    } catch (e) {
      expect(e).toBeInstanceOf(TabulaError);
      expect((e as TabulaError).message).toMatch(/Unknown variable "constructor"/);
    }
  });
});
