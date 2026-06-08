import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { evaluate, parse } from "../../src/index.js";
import { applyOverrides } from "../../src/overrides.js";
import type { Case, CivilDate, Env, TabulaAST, TimeSlot, TypeId } from "../../src/types.js";

// Node 20.11+ provides import.meta.dirname natively; the test runner is
// always Node. The source package itself does not depend on Node APIs.
const dirHere: string = import.meta.dirname;

/**
 * Conformance corpus harness — replays every fixture in
 * `test/conformance/fixtures/*.json` against the parser AND the evaluator,
 * asserting equality with the expected AST and day-map after applying the
 * documented normalisations below.
 *
 * AST normalisation (parse path):
 *   • `line` is stripped from every Case (the fixtures don't carry per-case
 *     line numbers; the parser does, and we don't penalise it).
 *   • `source` is stripped from every Case (override provenance is not part
 *     of the comparison).
 *
 * DayMap normalisation (eval path):
 *   • Time strings normalised to zero-padded HH:MM on both sides.
 *   • Times slot equality is field-by-field with normaliseTime applied.
 *
 * Fixtures are the committed synthetic golden outputs in `./fixtures`
 * (expected ASTs + day-maps for the sources in `../synthetic`). If the
 * fixtures directory is empty, the test skips with a single placeholder
 * assertion.
 */

const FIXTURES_DIR = join(dirHere, "fixtures");

interface Fixture {
  readonly schemaVersion: 1;
  readonly metadata: {
    readonly name: string;
    readonly source: string;
    readonly range: string;
    readonly overrides: string;
    readonly timezone: string;
    readonly extractedAt: string;
    readonly synthetic: boolean;
  };
  readonly source: string;
  readonly overrides: Record<TypeId, Case[]>;
  readonly env: Env;
  readonly range: { start: CivilDate; end: CivilDate };
  readonly expectedAST: TabulaAST;
  readonly expectedDayMap: Record<string, Record<TypeId, TimeSlot[]>>;
}

function loadFixtures(): { name: string; fixture: Fixture }[] {
  let entries: string[];
  try {
    entries = readdirSync(FIXTURES_DIR);
  } catch {
    return [];
  }
  const out: { name: string; fixture: Fixture }[] = [];
  for (const name of entries) {
    if (!name.endsWith(".json")) continue;
    const path = join(FIXTURES_DIR, name);
    if (!statSync(path).isFile()) continue;
    const fixture = JSON.parse(readFileSync(path, "utf-8")) as Fixture;
    out.push({ name, fixture });
  }
  return out;
}

function normaliseTime(s: string | null): string | null {
  if (s === null) return null;
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(s.trim());
  if (!m) return s;
  // biome-ignore lint/style/noNonNullAssertion: regex groups verified above
  return `${m[1]!.padStart(2, "0")}:${m[2]!.padStart(2, "0")}`;
}

interface NormalisedTimeSlot {
  start: string | null;
  end: string | null;
  flag: boolean;
  note: string;
}

function normaliseTimes(
  times: readonly { start: string; end: string | null; flag: boolean; note: string }[],
): NormalisedTimeSlot[] {
  return times.map((t) => ({
    start: normaliseTime(t.start),
    end: normaliseTime(t.end),
    flag: t.flag,
    note: t.note,
  }));
}

function normaliseAST(ast: TabulaAST): unknown {
  const structure: Record<string, unknown[]> = {};
  for (const [tidStr, cases] of Object.entries(ast.structure)) {
    structure[tidStr] = cases.map((c) => ({
      conditions: c.conditions,
      times: normaliseTimes(c.times),
    }));
  }
  return {
    version: ast.version,
    info: ast.info.map((e) => ({ infoId: e.infoId, value: e.value, detail: e.detail })),
    structure,
  };
}

function normaliseDayMap(
  dayMap: Record<string, Record<TypeId, readonly TimeSlot[]>>,
): Record<string, Record<string, NormalisedTimeSlot[]>> {
  const out: Record<string, Record<string, NormalisedTimeSlot[]>> = {};
  for (const [dateKey, byType] of Object.entries(dayMap)) {
    const row: Record<string, NormalisedTimeSlot[]> = {};
    for (const [tidStr, slots] of Object.entries(byType)) {
      row[tidStr] = normaliseTimes(slots);
    }
    out[dateKey] = row;
  }
  return out;
}

const fixtures = loadFixtures();

describe("conformance corpus — AST", () => {
  if (fixtures.length === 0) {
    it("no fixtures present — expected committed fixtures in ./fixtures", () => {
      expect(fixtures).toEqual([]);
    });
    return;
  }

  it.each(fixtures.map(({ name, fixture }) => ({ name, fixture })))(
    "$name AST matches expected after applyOverrides",
    ({ fixture }) => {
      const parsed = parse(fixture.source, fixture.env);
      const merged = applyOverrides(parsed, fixture.overrides);
      const actual = normaliseAST(merged);
      const expected = normaliseAST(fixture.expectedAST);
      expect(actual).toEqual(expected);
    },
  );
});

describe("conformance corpus — day-map", () => {
  if (fixtures.length === 0) return;

  it.each(fixtures.map(({ name, fixture }) => ({ name, fixture })))(
    "$name day-map matches expected output",
    ({ fixture }) => {
      const parsed = parse(fixture.source, fixture.env);
      const merged = applyOverrides(parsed, fixture.overrides);
      const actualDayMap = evaluate(merged, fixture.env, fixture.range);
      const actual = normaliseDayMap(actualDayMap);
      const expected = normaliseDayMap(fixture.expectedDayMap);
      expect(actual).toEqual(expected);
    },
  );
});
