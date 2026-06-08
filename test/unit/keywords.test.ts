import { describe, expect, it } from "vitest";
import { defaultKeywords } from "../../src/keywords.js";
import type { CanonicalWeekday } from "../../src/types.js";

/**
 * The tests intentionally use the *table form* to check the contract.
 * They do NOT depend on the parser; the parser builds its own reverse
 * lookup from these tables. Verifying the data here is the cheap way to
 * catch typos and accidental drift.
 */

const ALL_CANONICAL: CanonicalWeekday[] = ["mon", "tue", "wed", "thu", "fri", "eve", "hol"];

function reverseLookup(): Map<string, CanonicalWeekday> {
  const m = new Map<string, CanonicalWeekday>();
  for (const c of ALL_CANONICAL) {
    for (const a of defaultKeywords.weekdays[c]) {
      m.set(a, c);
    }
  }
  return m;
}

describe("defaultKeywords — weekday coverage", () => {
  it("has all seven canonical groups populated", () => {
    for (const c of ALL_CANONICAL) {
      expect(defaultKeywords.weekdays[c].length).toBeGreaterThan(0);
    }
  });

  it.each([
    // English
    ["mon", "mon"],
    ["monday", "mon"],
    ["fri", "fri"],
    ["saturday", "eve"],
    ["sunday", "hol"],
    // Italian
    ["lun", "mon"],
    ["martedì", "tue"],
    ["mercoledì", "wed"],
    ["sab", "eve"],
    ["dom", "hol"],
    ["vig", "eve"],
    ["fes", "hol"],
    // Spanish
    ["miércoles", "wed"],
    ["sábado", "eve"],
    ["domingo", "hol"],
    // French
    ["lundi", "mon"],
    ["dimanche", "hol"],
    // German
    ["mo", "mon"],
    ["di", "tue"],
    ["mi", "wed"],
    ["do", "thu"],
    ["fr", "fri"],
    ["sa", "eve"],
    ["so", "hol"],
    // Portuguese
    ["seg", "mon"],
    ["sex", "fri"],
    ["véspera", "eve"],
    ["feriado", "hol"],
    // Polish
    ["pn", "mon"],
    ["wt", "tue"],
    ["śr", "wed"],
    ["cz", "thu"],
    ["pt", "fri"],
    ["sb", "eve"],
    ["nd", "hol"],
    ["wigilia", "eve"],
    // Arabic
    ["الإثنين", "mon"],
    ["الأحد", "hol"],
    // Chinese (number system)
    ["一", "mon"],
    ["日", "hol"],
    // Japanese (planet system)
    ["月", "mon"],
    ["月曜", "mon"],
    ["金曜日", "fri"],
  ] satisfies ReadonlyArray<readonly [string, CanonicalWeekday]>)(
    "%s resolves to canonical %s",
    (alias, expected) => {
      expect(reverseLookup().get(alias)).toBe(expected);
    },
  );

  it("includes !-suffixed weekday variants for hol but excludes them from holiday specials", () => {
    expect(reverseLookup().get("dom!")).toBe("hol");
    expect(reverseLookup().get("sun!")).toBe("hol");
    expect(reverseLookup().get("fes!")).toBe("hol");
    // The very semantic point — `!` forms must NOT be in holidayAliases:
    expect(defaultKeywords.holidayAliases).not.toContain("dom!");
    expect(defaultKeywords.holidayAliases).not.toContain("sun!");
    expect(defaultKeywords.holidayAliases).not.toContain("fes!");
  });
});

describe("defaultKeywords — holiday & eve specials", () => {
  it("holidayAliases contain the no-suffix canonical hol forms", () => {
    expect(defaultKeywords.holidayAliases).toContain("sun");
    expect(defaultKeywords.holidayAliases).toContain("dom");
    expect(defaultKeywords.holidayAliases).toContain("hol");
    expect(defaultKeywords.holidayAliases).toContain("fes");
  });

  it("eveAliases contain Saturday-equivalents across languages", () => {
    expect(defaultKeywords.eveAliases).toContain("sat");
    expect(defaultKeywords.eveAliases).toContain("sab");
    expect(defaultKeywords.eveAliases).toContain("vig");
    expect(defaultKeywords.eveAliases).toContain("wigilia");
    expect(defaultKeywords.eveAliases).toContain("vortag");
  });

  it("eveAliases does NOT include the holiday set (no eve!/civic-only asymmetry)", () => {
    expect(defaultKeywords.eveAliases).not.toContain("hol");
    expect(defaultKeywords.eveAliases).not.toContain("dom");
  });
});

describe("defaultKeywords — disjointness (preflight)", () => {
  it("every alias maps to exactly one canonical weekday", () => {
    const seen = new Map<string, CanonicalWeekday>();
    for (const c of ALL_CANONICAL) {
      for (const a of defaultKeywords.weekdays[c]) {
        const prev = seen.get(a);
        expect(prev === undefined || prev === c, `alias "${a}" duplicated across canonicals`).toBe(
          true,
        );
        seen.set(a, c);
      }
    }
  });

  it("holidayAliases is a subset of the hol weekday group", () => {
    const holSet = new Set(defaultKeywords.weekdays.hol);
    for (const a of defaultKeywords.holidayAliases) {
      expect(holSet.has(a), `holidayAlias "${a}" missing from weekdays.hol`).toBe(true);
    }
  });

  it("eveAliases is a subset of the eve weekday group", () => {
    const eveSet = new Set(defaultKeywords.weekdays.eve);
    for (const a of defaultKeywords.eveAliases) {
      expect(eveSet.has(a), `eveAlias "${a}" missing from weekdays.eve`).toBe(true);
    }
  });
});
