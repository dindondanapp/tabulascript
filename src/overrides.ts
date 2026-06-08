/**
 * Override-injection API. Hosts construct typed Case structures and merge
 * them into a parsed TabulaAST via `applyOverrides`. The merge appends
 * override cases AFTER the user-source cases, exploiting the
 * "last-matching-case-wins" rule to ensure overrides take precedence.
 *
 * The package never computes liturgical dates itself — Easter,
 * Ambrosian Lent, etc. are host concerns. The host computes the dates,
 * builds Conditions via the helpers here, packages them into Cases, and
 * passes the whole map to `applyOverrides`.
 *
 * `buildOverride` provides a stable host-facing shape so the underlying
 * AST can evolve without breaking every caller. Hosts that need to
 * construct Cases directly can also do so — `applyOverrides` accepts any
 * `Record<TypeId, Case[]>`.
 */

import { TabulaError } from "./errors.js";
import type {
  CanonicalWeekday,
  Case,
  CivilDate,
  Condition,
  DateExpr,
  Interval,
  TabulaAST,
  TimeSlot,
  TypeId,
} from "./types.js";

// ─── Condition helpers ────────────────────────────────────────────────────

/** A condition matching a specific calendar-date range (inclusive). */
export function dateRangeCondition(from: CivilDate, to: CivilDate): Condition {
  const start: DateExpr = { kind: "date", d: from.d, m: from.m, y: from.y };
  const end: DateExpr = { kind: "date", d: to.d, m: to.m, y: to.y };
  return [{ kind: "range", start, end }];
}

/** A condition matching a single calendar date (point interval). */
export function dateCondition(date: CivilDate): Condition {
  return dateRangeCondition(date, date);
}

/** A condition matching a single weekday (point interval over the weekday axis). */
export function weekdayCondition(weekday: CanonicalWeekday): Condition {
  const expr: DateExpr = { kind: "weekday", value: weekday };
  return [{ kind: "range", start: expr, end: expr }];
}

/** A condition matching a contiguous weekday range (inclusive). */
export function weekdayRangeCondition(from: CanonicalWeekday, to: CanonicalWeekday): Condition {
  return [
    {
      kind: "range",
      start: { kind: "weekday", value: from },
      end: { kind: "weekday", value: to },
    },
  ];
}

/** A condition matching the holiday wildcard (Sunday OR civic holiday). */
export function holidayCondition(): Condition {
  return [{ kind: "holiday" } satisfies Interval];
}

/** A condition matching the eve wildcard (Saturday OR civic eve). */
export function eveCondition(): Condition {
  return [{ kind: "eve" } satisfies Interval];
}

// ─── Override builder ─────────────────────────────────────────────────────

/** Stable host-facing shape for one override. */
export interface OverrideSpec {
  /** The timetable block to inject into. */
  readonly typeId: TypeId;
  /**
   * AND chain of conditions. ALL conditions must match for the override
   * to fire. Use the helpers above to construct each entry.
   */
  readonly conditions: readonly Condition[];
  /**
   * The times to assign on matching days. Pass `[]` to suspend the block
   * (the canonical Ambrosian-Lent use case).
   */
  readonly times: readonly TimeSlot[];
}

/**
 * Construct one or more override-injection records suitable for passing
 * to `applyOverrides`. Pass any number of specs; they are grouped by
 * `typeId` in the result.
 */
export function buildOverride(...specs: readonly OverrideSpec[]): Record<TypeId, Case[]> {
  const out: Record<TypeId, Case[]> = {};
  for (const spec of specs) {
    const c: Case = {
      conditions: spec.conditions.map((cond) => cond.slice()),
      times: spec.times.slice(),
      line: null,
      source: "override",
    };
    if (out[spec.typeId] === undefined) out[spec.typeId] = [];
    // biome-ignore lint/style/noNonNullAssertion: just initialised above
    out[spec.typeId]!.push(c);
  }
  return out;
}

// ─── Merge into AST ───────────────────────────────────────────────────────

/**
 * Apply host-side override cases to a parsed AST, returning a NEW AST.
 * The original AST is not mutated. Override cases are appended AFTER user
 * cases per `typeId`, so the last-matching-case-wins rule makes them take
 * precedence at evaluation time.
 */
export function applyOverrides(
  ast: TabulaAST,
  overrides: Record<TypeId, readonly Case[]>,
): TabulaAST {
  const structure: Record<TypeId, Case[]> = {};
  for (const [tidStr, cases] of Object.entries(ast.structure)) {
    structure[Number(tidStr)] = cases.slice();
  }

  for (const [tidStr, overrideCases] of Object.entries(overrides)) {
    const tid = Number(tidStr);
    if (!Number.isFinite(tid)) {
      throw new TabulaError(`Invalid override type_id "${tidStr}"`);
    }
    if (structure[tid] === undefined) structure[tid] = [];
    // Tag the source as "override" if the host didn't already.
    const tagged = overrideCases.map((c) => ({
      ...c,
      source: c.source ?? ("override" as const),
    }));
    // biome-ignore lint/style/noNonNullAssertion: just initialised above
    structure[tid] = [...structure[tid]!, ...tagged];
  }

  return {
    version: ast.version,
    info: ast.info.slice(),
    structure,
  };
}
