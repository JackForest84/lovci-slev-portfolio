/**
 * Převede uživatelský keyword + matchMode na text vhodný pro
 * `to_tsquery('simple', ...)`. Spočítá se jednou při create/edit alarmu
 * a uloží do Stopar.tsQueryText — match-worker pak nemusí parsovat při
 * každém ticku.
 *
 * Pravidla:
 *  - Vstup: surový keyword od usera ("LEGO Technic", "iphone OR ipad").
 *  - Pipeline: lower → unaccent (na úrovni JS) → tokenize whitespace.
 *  - Speciální znaky odstraňujeme (`& | ! ( ) :` jsou tsquery operátory
 *    a nesmí prolézt z user-input — jinak `to_tsquery` selže).
 *  - Operátor mezi tokeny:
 *      ALL_WORDS    → `&`
 *      ANY_WORD     → `|`
 *      EXACT_PHRASE → `<->`
 *
 * Pozor: stejnou normalizaci (lower + unaccent) musí dělat i SQL trigger
 * `deal_compute_search_vector` v migraci, jinak by zápis ↔ čtení nesedělo.
 */

import type { StoparMatchMode } from "@prisma/client";

/** Strip diacritics — `unaccent` ekvivalent pro JS. */
function unaccent(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/**
 * Vrátí null pokud po normalizaci zbude prázdný řetězec → matching pak
 * keyword filtr přeskočí (alarm bere vše splňující ostatní podmínky).
 */
export function buildTsQueryText(
  rawKeyword: string | null | undefined,
  matchMode: StoparMatchMode,
): string | null {
  if (!rawKeyword) return null;

  const normalized = unaccent(rawKeyword.toLowerCase());
  // Tokenize: jen alfanumerika + akceptujeme apostrof uvnitř slov (např. "o'brien").
  // Vše ostatní (čárky, závorky, tsquery operátory) se rozdělí na whitespace.
  const tokens = normalized
    .split(/[^a-z0-9']+/i)
    .map((t) => t.replace(/^'+|'+$/g, "")) // trim apostrofů na okrajích
    .filter((t) => t.length > 0);

  if (tokens.length === 0) return null;

  // Escape: tsquery rozlišuje single quotes — `'lego'` literál.
  // Zde jsou tokens už čistě [a-z0-9'] takže žádný escape needed.
  const operator =
    matchMode === "ANY_WORD" ? " | " : matchMode === "EXACT_PHRASE" ? " <-> " : " & ";

  return tokens.map((t) => `'${t}'`).join(operator);
}
