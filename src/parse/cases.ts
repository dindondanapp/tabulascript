/**
 * Case-tree builder.
 *
 * Consumes the level-annotated `Line` stream for a single timetable block
 * and produces a flat `Case[]` where each case carries the AND-chain of
 * conditions inherited from its ancestors.
 *
 * The chain is grown / shrunk per line by comparing `line.level` to the
 * current chain depth:
 *
 *   level > chain.length  → error: skipped level
 *   level == chain.length → push to chain (sub-branch under current parent)
 *   level < chain.length  → truncate chain to `level` entries, then push
 *
 * A "leaf" is a line whose `:` separator is followed by a non-empty payload
 * (the times). A "branch" is a line whose `:` is followed by nothing — it
 * adds a condition to the chain but emits no case.
 *
 * A leaf may not have children (a sub-line at depth `chain.length` after a
 * leaf is parsed is an error).
 */

import { TabulaError } from "../errors.js";
import type { Case, Condition, Env } from "../types.js";
import { parseCondition } from "./conditions.js";
import type { Line } from "./lines.js";
import type { KeywordIndex } from "./operand.js";
import { parseTimes } from "./times.js";

/**
 * Split a case-line content into `[conditionText, paymentText]`, splitting at
 * the FIRST colon. The right side is either empty (branch) or the times text
 * (leaf). The condition text may itself contain colons inside times…
 * actually no, the condition layer doesn't use colons. Just the first `:`.
 */
function splitAtFirstColon(content: string, line: number): [string, string] {
  const idx = content.indexOf(":");
  if (idx < 0) {
    throw new TabulaError("Invalid case syntax (missing ':')", line);
  }
  return [content.slice(0, idx), content.slice(idx + 1)];
}

export function parseCases(
  lines: readonly Line[],
  env: Env,
  keywords: KeywordIndex,
  intervalAllowed: boolean,
): Case[] {
  const cases: Case[] = [];
  const chain: Condition[] = [];
  let parentLeaf = false;

  for (const ln of lines) {
    if (ln.level > chain.length) {
      throw new TabulaError("Level skipped", ln.line);
    }

    // Determine leaf vs branch: branch = nothing after the first colon.
    const [condText, payloadText] = splitAtFirstColon(ln.content, ln.line);
    const payload = payloadText.trim();
    const isLeaf = payload !== "";

    // Disallow leaf-under-leaf.
    if (ln.level === chain.length && parentLeaf && isLeaf) {
      throw new TabulaError("Sublevel inside a leaf", ln.line);
    }

    // Truncate chain to current level.
    if (ln.level < chain.length) {
      chain.length = ln.level;
    }
    // Parse this line's condition and append.
    const condition = parseCondition(condText, ln.line, env, keywords);
    chain.push(condition);
    parentLeaf = isLeaf;

    if (isLeaf) {
      const times = parseTimes(payload, ln.line, intervalAllowed);
      cases.push({
        conditions: chain.slice(), // snapshot
        times,
        line: ln.line,
      });
    }
  }

  return cases;
}
