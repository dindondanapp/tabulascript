/**
 * Default multilingual keyword tables for TabulaScript.
 *
 * The parser matches tokens against these tables case-insensitively (input is
 * lowercased; aliases are stored lowercased). All ten DinDonDan locales are
 * covered simultaneously — there is no "active language" parameter at parse
 * time. Hosts that want strictly monolingual behaviour can pass a narrower
 * `Env.keywords` to `parse()`.
 *
 * ── Semantics of the `!` suffix on holiday aliases ────────────────────────
 * `hol!`, `sun!`, `dom!`, `fes!` are weekday aliases for the canonical `hol`
 * group, but the `!` forms are NOT recognised as the holiday-special
 * wildcard. The asymmetry is meaningful:
 *
 *   `dom` (no suffix)  →  matches Sunday OR a civic holiday date
 *   `dom!` (suffix)    →  matches Sunday only, ignoring civic holidays
 *
 * The same pattern is provided for all languages here. This does NOT extend
 * to eve aliases (`sab!`, `vig!`, etc. are not recognised). If you want
 * symmetric `!eve` behaviour later, extend `EVE_WEEKDAY_ONLY` and update the
 * parser.
 *
 * ── Adding a language ─────────────────────────────────────────────────────
 * Append aliases to each canonical group. Lowercase. Use lowercased-with-
 * diacritics AND a stripped variant where users commonly omit accents
 * (`sáb` + `sab`). For Arabic and CJK languages, include both with and
 * without common prefixes (article ال in Arabic; 周/星期 in Chinese; 曜日 in
 * Japanese).
 *
 * ── Cross-language collisions ─────────────────────────────────────────────
 * Weekday abbreviations are non-conflicting in semantics across the covered
 * locales (`mar` = Tuesday in IT/ES/PT/RO; `dom` = Sunday in IT/ES/PT/RO;
 * `lun` = Monday in IT/ES/FR; `mo` = Monday in DE). The real collision
 * surface is variable names vs keyword aliases — the parser rejects such
 * names at parse time.
 */

import type { KeywordTables } from "./types.js";

// ─── Weekday aliases ──────────────────────────────────────────────────────
//
// Arrays below are hand-arranged with one *language* per line, comma-
// separated, so reviewers can scan locale-by-locale. The `biome-ignore
// format` pragma preserves that layout against the formatter's default of
// one element per line.

// biome-ignore format: per-language grouping
const MON = [
  "mon", "monday", // en
  "lun", "lunedì", "lunedi", // it (lunedì + unaccented)
  "lunes", // es
  "lundi", // fr
  "mo", "montag", // de
  "seg", "segunda", // pt (segunda-feira → segunda)
  "pn", "poniedziałek", "poniedzialek", // pl
  "الإثنين", "الاثنين", "إثنين", "اثنين", // ar (with/without article, both hamza forms)
  "一", "周一", "星期一", // zh (number form; both 周 and 星期 prefixes)
  "月", "月曜", "月曜日", // ja (planet character, with/without 曜/曜日)
];

// biome-ignore format: per-language grouping
// Tuesday
const TUE = [
  "tue", "tues", "tuesday",
  "mar", "martedì", "martedi", // it
  "martes", // es
  "mardi", // fr
  "di", "dienstag", // de
  "ter", "terça", "terca", "terça-feira", "terca-feira", // pt
  "wt", "wtorek", // pl
  "الثلاثاء", "ثلاثاء",
  "二", "周二", "星期二",
  "火", "火曜", "火曜日",
];

// biome-ignore format: per-language grouping
// Wednesday
const WED = [
  "wed", "weds", "wednesday",
  "mer", "mercoledì", "mercoledi", // it
  "mié", "mie", "miércoles", "miercoles", // es
  "mercredi", // fr
  "mi", "mittwoch", // de
  "qua", "quarta", "quarta-feira", // pt
  "śr", "sr", "środa", "sroda", // pl
  "الأربعاء", "أربعاء", "اربعاء",
  "三", "周三", "星期三",
  "水", "水曜", "水曜日",
];

// biome-ignore format: per-language grouping
// Thursday
const THU = [
  "thu", "thur", "thurs", "thursday",
  "gio", "giovedì", "giovedi", // it
  "jue", "jueves", // es
  "jeu", "jeudi", // fr
  "do", "donnerstag", // de
  "qui", "quinta", "quinta-feira", // pt
  "cz", "czwartek", // pl
  "الخميس", "خميس",
  "四", "周四", "星期四",
  "木", "木曜", "木曜日",
];

// biome-ignore format: per-language grouping
// Friday
const FRI = [
  "fri", "friday",
  "ven", "venerdì", "venerdi", // it
  "vie", "viernes", // es
  "vendredi", // fr (no short "ven" in fr; collides with Italian, same meaning, fine)
  "fr", "freitag", // de
  "sex", "sexta", "sexta-feira", // pt
  "pt", "piątek", "piatek", // pl
  "الجمعة", "جمعة",
  "五", "周五", "星期五",
  "金", "金曜", "金曜日",
];

/**
 * Eve canonical group — Saturday and pre-feast civic eves.
 *
 * Note the dual usage: tokens here appear BOTH as weekday operand aliases
 * (`mon-eve` means Mon..Sat as a range) AND as the holiday-special wildcard
 * in single-operand context (`eve:` alone means "any eve day"). The parser
 * disambiguates by context.
 */
// biome-ignore format: per-language grouping
const EVE = [
  "eve", // canonical English
  "sat", "saturday", // en weekday
  "sab", "sáb", "sabato", // it
  "sábado", "sabado", // es / pt
  "sam", "samedi", // fr
  "sa", "samstag", "sonnabend", // de
  "sb", "sobota", // pl
  "السبت", "سبت",
  "六", "周六", "星期六",
  "土", "土曜", "土曜日",
  // Liturgical "eve" labels (Italian vigilia, Polish wigilia, generic vespera)
  "vig", "vigilia",
  "wig", "wigilia",
  "vis", "vés", "ves", "véspera", "vespera", // pt
  "víspera", "vispera", // es
  "veille", "veil", // fr
  "vor", "vortag", // de
];

/**
 * Holiday canonical group — Sunday and pre-fixed civic holidays.
 *
 * As with `EVE`, tokens here appear in both weekday-operand and special-
 * holiday-wildcard contexts. The `!`-suffixed forms (`dom!`, `sun!`, etc.)
 * are EXCLUSIVELY weekday-operand aliases — they explicitly opt out of the
 * civic-holiday matching. See top of file.
 */
// biome-ignore format: per-language grouping
const HOL = [
  "hol", // canonical English short
  "sun", "sunday", // en weekday
  "dom", "domenica", // it
  "domingo", // es / pt
  "dim", "dimanche", // fr
  "so", "sonntag", // de
  "nd", "ndz", "niedziela", // pl
  "الأحد", "أحد", "احد",
  "日", "周日", "星期日", "星期天", // zh (周日 / 星期日 / 星期天 all mean Sunday)
  "日曜", "日曜日", // ja (overlaps with zh "日" — same meaning, fine)
  // Generic "festive" / "holiday" tokens
  "fes", "festivo", // it / es
  "feriado", "fer", // pt
  "férié", "ferie", "feri", // fr
  "feiertag", "feier", // de
  "święto", "swieto", "św", "sw", // pl
  "عيد", "العيد", // ar (eid / holiday)
  "祝", "祝日", // ja (shukujitsu)
  "节", "节日", "假日", // zh (jié = festival; jiérì = festival day; jiàrì = holiday)
];

/**
 * Suffixed-bang variants. These resolve to the canonical "hol" weekday but
 * are explicitly NOT included in `holidayAliases` — i.e., they match
 * Sundays-by-the-calendar but not civic holidays. Symmetric across locales.
 */
// biome-ignore format: per-language grouping
const HOL_WEEKDAY_ONLY = [
  "hol!", "sun!", "sunday!",
  "dom!", "domenica!", "domingo!",
  "dim!", "dimanche!",
  "so!", "sonntag!",
  "nd!", "niedziela!",
  "fes!", "festivo!",
  "feriado!", "feriado!",
  "férié!", "ferie!",
  "feiertag!",
  "święto!", "swieto!",
  "日!", "周日!", "星期日!",
  "日曜!", "日曜日!", "祝!", "祝日!",
  "الأحد!", "أحد!",
];

// ─── Special-wildcard alias lists ─────────────────────────────────────────

/**
 * Aliases that, when used as a single-operand condition, produce the holiday
 * wildcard `{ kind: "holiday" }` (matching Sunday OR a civic holiday date).
 *
 * Subset of HOL — does NOT include the `!`-suffixed variants.
 */
const HOLIDAY_SPECIAL: string[] = HOL.filter((a) => !a.endsWith("!"));

/**
 * Aliases that, when used as a single-operand condition, produce the eve
 * wildcard `{ kind: "eve" }` (matching Saturday OR a civic eve date). Same
 * tokens as the EVE weekday group (no `!` asymmetry on eves; see top).
 */
const EVE_SPECIAL: string[] = [...EVE];

// ─── Sanity check ─────────────────────────────────────────────────────────

// Surfaces overlapping aliases at module load (a token assigned to multiple
// weekdays would silently shadow). Throws at import time on misconfiguration.
function verifyDisjoint(groups: Record<string, readonly string[]>): void {
  const seen = new Map<string, string>();
  for (const [canonical, aliases] of Object.entries(groups)) {
    for (const alias of aliases) {
      const prev = seen.get(alias);
      if (prev !== undefined && prev !== canonical) {
        throw new Error(
          `defaultKeywords: alias "${alias}" assigned to both "${prev}" and "${canonical}"`,
        );
      }
      seen.set(alias, canonical);
    }
  }
}

const WEEKDAY_GROUPS = {
  mon: MON,
  tue: TUE,
  wed: WED,
  thu: THU,
  fri: FRI,
  eve: EVE,
  // The `hol` weekday set includes HOL plus the bang-suffixed variants.
  hol: [...HOL, ...HOL_WEEKDAY_ONLY],
} as const;

verifyDisjoint(WEEKDAY_GROUPS);

// ─── Export ───────────────────────────────────────────────────────────────

export const defaultKeywords: KeywordTables = Object.freeze({
  weekdays: Object.freeze({
    mon: Object.freeze([...MON]),
    tue: Object.freeze([...TUE]),
    wed: Object.freeze([...WED]),
    thu: Object.freeze([...THU]),
    fri: Object.freeze([...FRI]),
    eve: Object.freeze([...EVE]),
    hol: Object.freeze([...HOL, ...HOL_WEEKDAY_ONLY]),
  }),
  holidayAliases: Object.freeze([...HOLIDAY_SPECIAL]),
  eveAliases: Object.freeze([...EVE_SPECIAL]),
});
