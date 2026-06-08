/**
 * The TabulaScript AST and environment types. This file is the single source
 * of truth for the AST: `spec/ast-schema.json` is regenerated from it via
 * `ts-json-schema-generator`. Keep all language-public types here.
 */

import type { CivilDate, Weekday } from "./civilDate.js";

// ─── Public re-exports ────────────────────────────────────────────────────

export type { CivilDate, Weekday } from "./civilDate.js";

// ─── AST ──────────────────────────────────────────────────────────────────

/** Stable identifier for a timetable block type (mass / confessions / …),
 *  defined externally by the host's `Env.timetableBlocks`. */
export type TypeId = number;

/** Stable identifier for an info block type (phone / website / …),
 *  defined externally by the host's `Env.infoBlocks`. */
export type InfoId = number;

/** Canonical weekday labels used inside the AST. English-derived internal IDs;
 *  user-facing aliases are resolved to these via `Env.keywords.weekdays`. */
export type CanonicalWeekday = "mon" | "tue" | "wed" | "thu" | "fri" | "eve" | "hol";

/** Date-expression binary operators. `-` is subtraction. See spec/grammar.ebnf. */
export type BinOp = ">" | "<" | "+" | "-";

/** A date expression node — leaf or binary operator. */
export type DateExpr =
  | { kind: "weekday"; value: CanonicalWeekday }
  | { kind: "date"; d: number | "*"; m: number | "*"; y: number | "*" }
  | { kind: "days"; value: number }
  | { kind: "variable"; name: string }
  | { kind: "binop"; op: BinOp; left: DateExpr; right: DateExpr };

/** A single matching interval inside a condition's OR list. */
export type Interval =
  | { kind: "holiday" }
  | { kind: "eve" }
  | { kind: "range"; start: DateExpr; end: DateExpr }; // single-operand: start === end

/** A condition is an OR over intervals (comma-separated in source). */
export type Condition = Interval[];

/** Time slot inside a timetable leaf. */
export interface TimeSlot {
  /** "HH:MM". */
  readonly start: string;
  /** "HH:MM" or null for a point time. */
  readonly end: string | null;
  /** True if the source carried a trailing '*'. */
  readonly flag: boolean;
  /** Free-form text from `[…]`. Empty string if none. */
  readonly note: string;
}

/** Provenance for a case — `user` for parsed source, `override` for injected. */
export type CaseSource = "user" | "override";

/** A compiled case: AND-chain of OR conditions → time slots. The chain is the
 *  flattened indentation hierarchy (one entry per indent level). */
export interface Case {
  /** AND chain (one entry per indent level). */
  readonly conditions: Condition[];
  readonly times: TimeSlot[];
  /** 1-indexed line in the source where the case's leaf appears, or `null`
   *  for cases that originated from host-side overrides. */
  readonly line: number | null;
  /** Optional discriminator; `undefined` is interpreted as `"user"`. */
  readonly source?: CaseSource;
}

export interface InfoEntry {
  readonly infoId: InfoId;
  readonly value: string;
  readonly detail: string;
  /** 1-indexed source line. */
  readonly line: number;
}

/** Root AST. The version field gates host compatibility — bump on breaking
 *  shape changes. */
export interface TabulaAST {
  readonly version: 1;
  /** Order-preserving. */
  readonly info: InfoEntry[];
  /** Keyed by `TypeId`. Last matching case per key wins at evaluation time. */
  readonly structure: Record<TypeId, Case[]>;
}

// ─── Environment ──────────────────────────────────────────────────────────

/** A multi-name registry for a single block type. */
export interface BlockTypeEntry {
  /** Localised display names; the parser matches block labels case-insensitively. */
  readonly names: readonly string[];
  /** If false, time intervals (`HH:MM-HH:MM`) are rejected for this block type. */
  readonly interval: boolean;
}

/** Multi-language alias tables for keyword recognition. See `src/keywords.ts`
 *  for the defaults that ship with the package. */
export interface KeywordTables {
  /** Canonical → alias list. Aliases are matched case-insensitively. */
  readonly weekdays: Readonly<Record<CanonicalWeekday, readonly string[]>>;
  /** Tokens that resolve to a `{ kind: "holiday" }` interval. */
  readonly holidayAliases: readonly string[];
  /** Tokens that resolve to a `{ kind: "eve" }` interval. */
  readonly eveAliases: readonly string[];
}

/** Calendar of dates considered holidays (or eves) for evaluation. */
export interface HolidayCalendar {
  /** Year-agnostic fixed civic dates. */
  readonly fixedDates: readonly { m: number; d: number }[];
  /** Weekdays that automatically count (e.g., Sundays for holidays). */
  readonly weekdays: ReadonlySet<Weekday>;
}

/** Environment injected into `parse` and `evaluate`. */
export interface Env {
  /** Timetable block registry, keyed by TypeId. */
  readonly timetableBlocks: Record<TypeId, BlockTypeEntry>;
  /** Info block registry, keyed by InfoId. */
  readonly infoBlocks: Record<InfoId, { names: readonly string[] }>;
  /** Year-keyed liturgical date variables: variables[name][year]. */
  readonly variables: Record<string, Record<number, CivilDate>>;
  /** Keyword aliases. If omitted, the parser falls back to `defaultKeywords`. */
  readonly keywords?: KeywordTables;
  /** Holiday calendar for evaluation. Defaults to the Italian civic set. */
  readonly holidays?: HolidayCalendar;
  /** Eve calendar for evaluation. Defaults to the Italian civic set. */
  readonly eves?: HolidayCalendar;
  /** Optional ISO 639-1 hint — UX only, never affects parser recognition. */
  readonly locale?: string;
}
