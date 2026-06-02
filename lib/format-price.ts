export function formatPrice(price: number | null | undefined): string {
  if (price === null || price === undefined) return "Neznámá cena";
  if (price === 0) return "Zdarma";

  return new Intl.NumberFormat("cs-CZ", {
    style: "currency",
    currency: "CZK",
    maximumFractionDigits: 0,
  }).format(price);
}

/**
 * Spočítá procento slevy z původní a aktuální ceny. Vrací `null`, pokud některá
 * cena chybí nebo původní není vyšší než aktuální.
 *
 * Jeden zdroj pravdy — dřív byl identický vzorec duplikovaný ve 4 routách
 * (POST/PATCH /api/deals, /api/deals/queue, candidate publish).
 */
export function computeDiscountPercent(
  originalPrice: number | null | undefined,
  currentPrice: number | null | undefined,
): number | null {
  if (originalPrice && currentPrice && originalPrice > currentPrice) {
    return Math.round(((originalPrice - currentPrice) / originalPrice) * 100);
  }
  return null;
}
