/**
 * Public parse entrypoint.
 *
 *   parse(source, env) → TabulaAST
 *
 * Pipeline:
 *
 *   source string
 *      ↓                          (scanLines)
 *   Line[]   ← tab-indented, comment/blank-stripped, 1-indexed
 *      ↓                          (splitBlocks)
 *   { info: InfoEntry[],
 *     timetableLines: Map<TypeId, Line[]> }
 *      ↓                          (parseCases per block)
 *   structure: Record<TypeId, Case[]>
 *      ↓
 *   TabulaAST { version: 1, info, structure }
 *
 * Keyword resolution and variable-name collision detection use the
 * `KeywordIndex` built from `env.keywords ?? defaultKeywords`.
 */

import { TabulaError } from "../errors.js";
import type { Case, Env, TabulaAST, TypeId } from "../types.js";
import { splitBlocks } from "./blocks.js";
import { parseCases } from "./cases.js";
import { scanLines } from "./lines.js";
import { buildKeywordIndex } from "./operand.js";

export function parse(source: string, env: Env): TabulaAST {
  const keywords = buildKeywordIndex(env.keywords);

  // Variable-name vs keyword-alias collision check — surfaced eagerly
  // rather than silently shadowing the keyword. Validating once at the env
  // edge is sufficient — by the time an operand-level token is resolved, the
  // weekday lookup will have caught the shadowed name, making the
  // operand-level check unreachable in normal flow.
  for (const varName of Object.keys(env.variables)) {
    if (keywords.allAliases.has(varName.toLowerCase())) {
      throw new TabulaError(
        `Variable name "${varName}" collides with keyword alias; rename the variable in env.variables`,
      );
    }
  }

  const lines = scanLines(source);
  const { info, timetableLines } = splitBlocks(lines, env);

  const structure: Record<TypeId, Case[]> = {};
  for (const [typeId, blockLines] of timetableLines) {
    const interval = env.timetableBlocks[typeId]?.interval ?? false;
    structure[typeId] = parseCases(blockLines, env, keywords, interval);
  }

  return { version: 1, info, structure };
}
