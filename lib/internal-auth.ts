import { createHash, timingSafeEqual } from "crypto";

/**
 * Konstantní porovnání dvou stringů (obrana proti timing-attacku) pro tajné
 * tokeny interních/cron endpointů.
 *
 * Oba vstupy hashujeme přes SHA-256 na fixních 32 bajtů → `timingSafeEqual`
 * nehrozí výjimkou při nestejné délce a časem neuniká ani délka tajemství.
 */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * True, pokud `provided` odpovídá některému z (neprázdných) přijímaných tokenů.
 * Chybějící/prázdný `provided` i prázdné akceptované tokeny → false (fail-closed:
 * nenakonfigurovaný secret nikoho nepustí). Bez short-circuitu, ať časem neuniká,
 * který token sedl.
 */
export function matchesToken(
  provided: string | null | undefined,
  ...accepted: (string | null | undefined)[]
): boolean {
  if (!provided) return false;
  let ok = false;
  for (const t of accepted) {
    if (t && safeEqual(provided, t)) ok = true;
  }
  return ok;
}
