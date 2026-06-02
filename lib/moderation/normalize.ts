/**
 * Normalizační pipeline pro text moderaci.
 *
 * Vrací DVĚ varianty normalizovaného textu:
 *   - `lenient`: zachovaná struktura slov (tokenizace na whitespace), pro word-boundary match
 *   - `strict`:  všechny non-[a-z] odstraněny, pro detekci obfuskace mezerami/symboly
 *
 * Pipeline (applied to oběma výstupům, rozdíl jen v kroku 6):
 *   1. toLowerCase
 *   2. homoglyph map (cyrilice/IPA/řečtina → latinka) — MUSÍ být PŘED NFKD,
 *      protože NFKD neřeší cyrilici
 *   3. leet map (4/@→a, 3→e, 1/!→i, 0→o, 5/$→s, 7→t, |→l, 8→b)
 *   4. NFKD + strip combining marks (diakritika)
 *   5. collapse 3+ opakování stejného znaku → 1 ("fuuuck" → "fuck",
 *      "book" zůstane "book", collapse je jen na 3+)
 *   6. lenient: non-[a-z] → mezera, následné collapse whitespace
 *      strict:  non-[a-z] → "" (konkatenace)
 */

// Homoglyphs: znaky vypadající jako latinka (cyrilice, IPA, řecké…)
// Rozšiřovat opatrně — snadno zavede false positives.
const HOMOGLYPHS: Record<string, string> = {
  // Cyrilice (jen vizuálně identické páry, sémantická shoda se neřeší —
  // obfuskátoři vybírají podle vzhledu, ne zvuku)
  а: "a", е: "e", о: "o", р: "p", с: "c", у: "y", х: "x",
  і: "i", ј: "j", ѕ: "s", қ: "k",
  к: "k", т: "t", м: "m",
  // IPA / Latin Extended
  ɡ: "g", ӏ: "l",
  // Řečtina
  α: "a", ε: "e", ο: "o", ρ: "p", τ: "t", κ: "k", ν: "v", ι: "i",
};

// Leetspeak mapa. `1`/`!` → `i` (ne `l`), protože `1` v roli `l` je méně časté
// u sprostých slov. `|` → `l` (cover pro "|oser" typ).
const LEET: Record<string, string> = {
  "4": "a", "@": "a",
  "3": "e",
  "1": "i", "!": "i",
  "0": "o",
  "5": "s", $: "s",
  "7": "t", "+": "t",
  "|": "l",
  "8": "b",
};

export interface NormalizedText {
  /** Lenient: zachované mezery, pro token-level match. */
  lenient: string;
  /** Strict: všechno non-[a-z] pryč, pro maskovanou detekci. */
  strict: string;
}

/** Hlavní export: normalize input → lenient + strict. */
export function normalizeText(input: string): NormalizedText {
  if (!input) return { lenient: "", strict: "" };

  // Kroky 1-3 po znakech (homoglyphs + leet + lowercase)
  let pre = "";
  for (const ch of input.toLowerCase()) {
    if (HOMOGLYPHS[ch]) pre += HOMOGLYPHS[ch];
    else if (LEET[ch]) pre += LEET[ch];
    else pre += ch;
  }

  // Krok 4: NFKD + strip diakritiky
  const stripped = pre.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

  // Krok 5: collapse 3+ opakování → 1
  const collapsed = stripped.replace(/([a-z])\1{2,}/g, "$1");

  // Krok 6: dvě varianty
  const lenient = collapsed.replace(/[^a-z]+/g, " ").trim();
  const strict = collapsed.replace(/[^a-z]+/g, "");

  return { lenient, strict };
}

/** Pomůcka: normalize jednotlivé slovníkové slovo (jen strict-style). */
export function normalizeWord(word: string): string {
  return normalizeText(word).strict;
}
