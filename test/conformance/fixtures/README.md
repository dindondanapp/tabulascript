# Conformance fixtures

Each `*.json` in this directory is a synthetic conformance fixture: the expected AST and day-map for a source in `test/conformance/synthetic/`. Inputs (`synthetic/`) and outputs (here) are both committed, and `pnpm test:conformance` runs the TypeScript parser/evaluator against them.

## What's committed

Only synthetic, hand-curated fixtures. No production church data. No real-DB-derived content of any kind. The inputs (sources, env, manifest) live alongside under `test/conformance/synthetic/`.

## How they were generated

The expected ASTs and day-maps were produced once by running the synthetic sources through a reference oracle that is **not** part of this package. The committed fixtures are the source of truth.

## Adding a new case

1. Add a `.tabula` source to `synthetic/sources/` covering the parser/evaluator surface you want to lock in.
2. Append an entry to `synthetic/manifest.json` with the range and overrides keys.
3. Produce the expected fixture and commit both the source and the fixture. For outside contributions, hand-author the expected JSON to match the documented semantics (`spec/semantics.md`); a maintainer reconciles it against the reference oracle before merge.

## Never commit real data

Fixtures derived from real church timetables (the `ch_*.json` prefix, gitignored) MUST NEVER be committed.
