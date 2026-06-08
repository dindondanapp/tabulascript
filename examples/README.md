# TabulaScript examples

Source-only `.tabula` files that demonstrate common patterns. These are illustrative — they parse against a representative `Env`, but they are NOT conformance fixtures (those live in `test/conformance/fixtures/`).

| File | Demonstrates |
|---|---|
| `parish-simple.tabula`       | Minimal weekly schedule: weekday range + Saturday vigil + Sunday morning masses. |
| `parish-with-confessions.tabula` | Two block types — masses (single times) and confessions (intervals). |
| `seasonal.tabula`            | Date arithmetic on the `pasqua` variable (Lent, Easter, Pentecost), wrap-around Christmas season, "first Sunday of month" with `hol > 1/*`. |
| `multilingual.tabula`        | Same file uses Italian, English, and Spanish block labels and weekday aliases. The parser doesn't care — it resolves via env. |

## Trying them

Each file is plain UTF-8 text. To run it through the parser, build an `Env` that includes the block-type names the file uses (`Messe`, `Confessioni`, etc.) and any variables it references (`pasqua`), then:

```ts
import { readFileSync } from "node:fs";
import { parse, evaluate } from "@dindondanapp/tabulascript";

const source = readFileSync("./parish-simple.tabula", "utf8");
const ast = parse(source, env);
const days = evaluate(ast, env, { start: ..., end: ... });
```

See the package README for the full quickstart and `spec/semantics.md` for what each construct means.
