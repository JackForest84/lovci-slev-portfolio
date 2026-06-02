/**
 * Match engine: dictionary + disguised detekce + allowlist.
 *
 * Dva módy detekce:
 *   1. TOKEN MATCH (lenient): token (souvislá sekvence písmen) musí obsahovat
 *      slovníkové slovo. Plná severita ze slovníku.
 *   2. DISGUISED MATCH (strict): slovníkové slovo je substring v strict textu,
 *      ale v lenient tokenech se nenašlo (→ muselo být oddělené mezerou/symbolem).
 *      Severity VŽDY `review` — kontext je ztracen, auto-block by generoval
 *      false positives ("class assault" → "classassault" → "ass" false-block).
 *
 * Allowlist:
 *   - pokud lenient-token, ve kterém se slovníkové slovo našlo, je ve whitelistu
 *     → hit se zahodí (standard false-positive mitigation: class/pass/password/
 *      sekunda/sekundant…)
 *   - na disguised match allowlist neaplikujeme (nemáme token kontext)
 */

import type { NormalizedText } from "./normalize";

export type Severity = "block" | "review";

export interface Dictionary {
  /** Tvrdé vulgarity / rasové urážky / jednoznačné závadné patterny. */
  block: ReadonlySet<string>;
  /** Mírnější / ambiguous / kontextově závislé. */
  review: ReadonlySet<string>;
  /** Tokeny, které pokud obsahují slovníkové slovo, jsou OK (false-positive). */
  allowlist: ReadonlySet<string>;
}

export interface Match {
  /** Normalizované slovníkové slovo, které způsobilo hit. */
  word: string;
  /** Severita po aplikaci disguised downgradu. */
  severity: Severity;
  /** True = hit pochází jen z strict (disguised) matche. */
  disguised: boolean;
  /** Lenient token, kde slovo bylo nalezeno (prázdné pro disguised). */
  context: string;
}

/**
 * Najdi všechny hity v normalizovaném textu.
 * Výkon: O(T × W) kde T = počet tokenů, W = velikost slovníku.
 * Při avg T = 80, W = 200 → ~16k porovnání, pod 1 ms.
 */
export function findMatches(norm: NormalizedText, dict: Dictionary): Match[] {
  const matches: Match[] = [];
  const seen = new Set<string>();
  /** Slova, u kterých lenient pass potvrdil allowlist (skip disguised). */
  const allowlisted = new Set<string>();

  const tokens = norm.lenient ? norm.lenient.split(" ").filter(Boolean) : [];

  // Helper: pro slovo `w`, projdi tokeny:
  //   - vrátí `{ctx}` při legitimním hitu
  //   - vrátí `"allowlisted"` pokud slovo někde je, ale všechny kontexty jsou v allowlistu
  //   - vrátí `null` pokud slovo v žádném tokenu nebylo
  function matchInTokens(w: string): { ctx: string } | "allowlisted" | null {
    let sawContained = false;
    let allAllowed = true;
    for (const tok of tokens) {
      if (!tok.includes(w)) continue;
      sawContained = true;
      if (dict.allowlist.has(tok)) continue;
      allAllowed = false;
      return { ctx: tok };
    }
    if (sawContained && allAllowed) return "allowlisted";
    return null;
  }

  // 1. Block-tier (lenient)
  for (const w of dict.block) {
    const r = matchInTokens(w);
    if (r === null) continue;
    if (r === "allowlisted") {
      allowlisted.add(w);
      continue;
    }
    matches.push({ word: w, severity: "block", disguised: false, context: r.ctx });
    seen.add(w);
  }

  // 2. Review-tier (lenient)
  for (const w of dict.review) {
    if (seen.has(w)) continue;
    const r = matchInTokens(w);
    if (r === null) continue;
    if (r === "allowlisted") {
      allowlisted.add(w);
      continue;
    }
    matches.push({ word: w, severity: "review", disguised: false, context: r.ctx });
    seen.add(w);
  }

  // 3. Disguised block-tier → review (allowlist check přes strict variantu)
  for (const w of dict.block) {
    if (seen.has(w) || allowlisted.has(w)) continue;
    if (!norm.strict.includes(w)) continue;
    if (isCoveredByAllowlist(w, norm.strict, dict.allowlist)) continue;
    matches.push({ word: w, severity: "review", disguised: true, context: "" });
    seen.add(w);
  }

  // 4. Disguised review-tier
  for (const w of dict.review) {
    if (seen.has(w) || allowlisted.has(w)) continue;
    if (!norm.strict.includes(w)) continue;
    if (isCoveredByAllowlist(w, norm.strict, dict.allowlist)) continue;
    matches.push({ word: w, severity: "review", disguised: true, context: "" });
    seen.add(w);
  }

  return matches;
}

/**
 * Strict-level allowlist: existuje allowlist entry, která (a) obsahuje bad-word
 * jako substring, a (b) sama je substring ve strict textu?
 * → ano, a tudíž disguised match je false-positive.
 *
 * Př.: bad="cock", strict="peacocktv…", allowlist obsahuje "peacock"
 *   → "peacock".includes("cock") ✓ a "peacocktv".includes("peacock") ✓ → covered.
 */
function isCoveredByAllowlist(
  badWord: string,
  strict: string,
  allowlist: ReadonlySet<string>,
): boolean {
  for (const allowed of allowlist) {
    if (!allowed.includes(badWord)) continue;
    if (strict.includes(allowed)) return true;
  }
  return false;
}
