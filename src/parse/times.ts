/**
 * Time-slot parsing.
 *
 * Syntax (per spec/grammar.ebnf):
 *
 *   times      = "-" | time_slot { "," time_slot }
 *   time_slot  = time [ "-" time ] [ "*" ] [ "[" note "]" ]
 *   time       = HH ":" MM           (HH ∈ [0,24], MM ∈ [0,60] — the upper
 *                                     bounds are intentionally off-by-one)
 *
 * The `[note]` capture is consumed BEFORE the trailing `*` flag, then
 * before the optional `-end` part. Notes are passed through verbatim and
 * may contain commas: the slot list is split only on commas outside `[...]`.
 */

import { TabulaError } from "../errors.js";
import type { TimeSlot } from "../types.js";

const TIME_RE = /^(\d{1,2}):(\d{1,2})$/;

function parseTime(token: string, line: number): string {
  const t = token.trim();
  const match = TIME_RE.exec(t);
  if (!match) {
    throw new TabulaError(`Invalid time syntax "${token}"`, line);
  }
  // biome-ignore lint/style/noNonNullAssertion: regex captures verified above
  const h = Number.parseInt(match[1]!, 10);
  // biome-ignore lint/style/noNonNullAssertion: regex captures verified above
  const m = Number.parseInt(match[2]!, 10);
  // h ≤ 24, m ≤ 60 — the upper bounds are intentionally off-by-one.
  if (h < 0 || h > 24 || m < 0 || m > 60) {
    throw new TabulaError(`Invalid time "${h}:${m}"`, line);
  }
  // Normalise to HH:MM with leading zeros.
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

/**
 * Split a `times` payload into time-slot chunks on top-level commas, so
 * commas inside a `[note]` stay part of the note. A slot has at most one
 * note, it ends the slot, and brackets don't nest.
 */
function splitSlots(text: string, line: number): string[] {
  const parts: string[] = [];
  let inNote = false;
  let afterNote = false;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string;
    if (inNote) {
      if (c === "[") throw new TabulaError("Nested [ in time slot note", line);
      if (c === "]") {
        inNote = false;
        afterNote = true;
      }
    } else if (c === ",") {
      parts.push(text.slice(start, i));
      start = i + 1;
      afterNote = false;
    } else if (c === "]") {
      throw new TabulaError("Unmatched ] in time slot", line);
    } else if (afterNote && c === "[") {
      throw new TabulaError("Only one [note] per time slot", line);
    } else if (afterNote && c.trim() !== "") {
      throw new TabulaError("Unexpected text after [note] in time slot", line);
    } else if (c === "[") {
      inNote = true;
    }
  }
  if (inNote) throw new TabulaError("Unclosed [ in time slot", line);
  parts.push(text.slice(start));
  return parts;
}

/**
 * Parse a `times` payload. `intervalAllowed` reflects the timetable
 * block's `allow_interval` flag — when false, `HH:MM-HH:MM` is rejected.
 *
 * Returns `[]` for the bare-dash "no times today" leaf.
 */
export function parseTimes(text: string, line: number, intervalAllowed: boolean): TimeSlot[] {
  const trimmed = text.trim();
  if (trimmed === "") return [];
  if (trimmed === "-") return [];

  const out: TimeSlot[] = [];
  for (const raw of splitSlots(trimmed, line)) {
    let chunk = raw.trim();
    let note = "";

    // [note] suffix — strip first.
    if (chunk.endsWith("]")) {
      // splitSlots guarantees a balanced, non-nested `[` in this chunk.
      const openIdx = chunk.indexOf("[");
      note = chunk.slice(openIdx + 1, -1).trim();
      chunk = chunk.slice(0, openIdx).trim();
    }

    // Trailing `*` flag.
    let flag = false;
    if (chunk.endsWith("*")) {
      flag = true;
      chunk = chunk.slice(0, -1).trim();
    }

    // Optional end time after `-`.
    const dashIdx = chunk.indexOf("-");
    let start: string;
    let end: string | null;
    if (dashIdx >= 0) {
      if (!intervalAllowed) {
        throw new TabulaError("This block type requires single times", line);
      }
      start = parseTime(chunk.slice(0, dashIdx), line);
      end = parseTime(chunk.slice(dashIdx + 1), line);
    } else {
      start = parseTime(chunk, line);
      end = null;
    }

    out.push({ start, end, flag, note });
  }
  return out;
}
