/**
 * Bezpečná serializace objektu do `<script type="application/ld+json">`.
 *
 * Problém: `JSON.stringify` escapuje uvozovky, ale NE sekvenci `</script>`
 * ani znaky `<` `>` `&`. Pokud do JSON-LD vstupuje uživatelský obsah
 * (`deal.title`, `store.name`, `deal.description` …) a serializovaný string
 * se vloží do `<script>` bloku přes `dangerouslySetInnerHTML`, může titulek
 * typu `</script><img src=x onerror=…>` uzavřít skriptový element a vložit do
 * stránky spustitelný markup → stored XSS (CSP má `'unsafe-inline'`,
 * nezachytí to).
 *
 * Řešení: `<` `>` `&` nahradíme jejich `\uXXXX` escape sekvencemi. Výsledek je
 * stále validní JSON (prohlížeč ho naparsuje jako JSON-LD se stejnými
 * hodnotami), ale HTML parser už `</script>` neuvidí.
 *
 * Pozn.: U+2028/U+2029 ZDE escapovat netřeba — obsah `application/ld+json` se
 * parsuje jako JSON (kde jsou validní), ne jako inline JS proměnná.
 *
 * Použití:
 *   <script type="application/ld+json"
 *     dangerouslySetInnerHTML={{ __html: jsonLdHtml(data) }} />
 */
export function jsonLdHtml(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}
