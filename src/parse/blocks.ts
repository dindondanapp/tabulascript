/**
 * Block detector.
 *
 * Given the full line stream, splits it into:
 *
 *   • `info`  — `#label: value [detail]` lines, parsed eagerly into InfoEntry[].
 *   • per-timetable-block sub-streams keyed by `TypeId`, each forwarded to
 *     `parseCases` along with the block's `allow_interval` flag.
 *
 * Label matching is case-insensitive against `Env.timetableBlocks[*].names`
 * and `Env.infoBlocks[*].names` — these multi-name registries are the
 * mechanism by which block labels localise (Italian "Messe" / English
 * "Masses" / Spanish "Misas" all resolve to the same TypeId).
 */

import { TabulaError } from "../errors.js";
import type { Env, InfoEntry, InfoId, TypeId } from "../types.js";
import type { Line } from "./lines.js";

// ─── Info-block detection ────────────────────────────────────────────────

const INFO_PREFIX = "#";

/** Find an info_id whose name set contains `label` (case-insensitive). */
function resolveInfoId(label: string, env: Env): InfoId | null {
  const target = label.toLowerCase();
  for (const [id, row] of Object.entries(env.infoBlocks)) {
    for (const name of row.names) {
      if (name.toLowerCase() === target) return Number.parseInt(id, 10);
    }
  }
  return null;
}

/** Find a type_id whose name set contains `label` (case-insensitive). */
function resolveTypeId(label: string, env: Env): TypeId | null {
  const target = label.toLowerCase();
  for (const [id, row] of Object.entries(env.timetableBlocks)) {
    for (const name of row.names) {
      if (name.toLowerCase() === target) return Number.parseInt(id, 10);
    }
  }
  return null;
}

function parseInfoLine(content: string, line: number, env: Env): InfoEntry {
  // content starts with "#".
  const body = content.slice(1);
  const colonIdx = body.indexOf(":");
  if (colonIdx < 0) {
    throw new TabulaError("Invalid info block: missing ':'", line);
  }
  const label = body.slice(0, colonIdx).trim();
  let value = body.slice(colonIdx + 1).trim();
  let detail = "";

  // Optional `[detail]` suffix.
  if (value.endsWith("]")) {
    const openIdx = value.indexOf("[");
    if (openIdx < 0) {
      throw new TabulaError("Invalid use of parentheses in info definition", line);
    }
    detail = value.slice(openIdx + 1, -1).trim();
    value = value.slice(0, openIdx).trim();
  }

  const infoId = resolveInfoId(label, env);
  if (infoId === null) {
    throw new TabulaError(`Unrecognized info block identifier "${label}"`, line);
  }

  return { infoId, value, detail, line };
}

// ─── Timetable-block detection ────────────────────────────────────────────

/** A label-only line is a timetable-block opener: text ending with ":" and
 *  nothing else (a single trailing colon, no tabs). */
function isBlockLabelLine(content: string): boolean {
  return content.length > 0 && content.endsWith(":") && !content.includes(":", 0) === false
    ? content.endsWith(":") && content.slice(0, -1).indexOf(":") < 0 && !content.includes("\t")
    : false;
}

// A block label is a line that ends in ":" — but we also require level == 0
// to avoid swallowing an indented case that happens to be a pure-condition
// branch.
function looksLikeBlockLabel(ln: Line): boolean {
  return ln.level === 0 && ln.content.endsWith(":") && !ln.content.endsWith("::");
}

// ─── Split orchestrator ──────────────────────────────────────────────────

export interface BlockSplit {
  info: InfoEntry[];
  /** Per-type-id, the contiguous case lines. */
  timetableLines: Map<TypeId, Line[]>;
}

export function splitBlocks(lines: readonly Line[], env: Env): BlockSplit {
  const info: InfoEntry[] = [];
  const timetableLines = new Map<TypeId, Line[]>();
  let currentType: TypeId | null = null;

  for (const ln of lines) {
    // Info line?
    if (ln.content.startsWith(INFO_PREFIX)) {
      info.push(parseInfoLine(ln.content, ln.line, env));
      continue;
    }

    // Timetable block opener?
    if (looksLikeBlockLabel(ln)) {
      const label = ln.content.slice(0, -1).trim();
      const typeId = resolveTypeId(label, env);
      if (typeId !== null) {
        currentType = typeId;
        // A block label unconditionally resets its block: a second
        // `Apertura:` in the same source discards everything the first
        // `Apertura:` accumulated.
        timetableLines.set(typeId, []);
        continue;
      }
      // If the label doesn't resolve, it falls through and is treated as a
      // case line under the current block.
    }

    if (currentType === null) {
      throw new TabulaError("Unexpected line before first block", ln.line);
    }
    // biome-ignore lint/style/noNonNullAssertion: currentType set ⇒ map entry exists
    timetableLines.get(currentType)!.push(ln);
  }

  return { info, timetableLines };
}

// Reference for the unused export (kept for symmetry with the spec). Not
// used; the simpler `looksLikeBlockLabel` is what's actually called.
export { isBlockLabelLine as _isBlockLabelLine };
