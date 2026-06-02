/**
 * URL safety / SSRF guards.
 *
 * Centralizovaná logika pro ověření, že URL nemíří do interní sítě.
 * Použito v `/api/fetch-meta` (scrape OG metadat) a `/api/uploads/deals`
 * (auto-download hero obrázku) — kdykoliv server fetchuje cizí URL na
 * základě uživatelského vstupu, MUSÍ projít přes `isUrlSafe()`.
 *
 * Princip: blacklist privátních / loopback / link-local / multicast
 * rozsahů pro IPv4 i IPv6, plus IPv4-mapped IPv6 (`::ffff:x.x.x.x`).
 * DNS resolve přes `dns.lookup({all: true})` — kontrolujeme všechny
 * vrácené adresy, ne jen první (jinak by stačil DNS round-robin se
 * směsí veřejné + privátní IP).
 *
 * NENÍ to obrana proti DNS rebinding mid-request (mezi `lookup` a
 * `fetch` se může záznam změnit). Mitigace: krátký timeout + zákaz
 * redirectů (každý redirect by stejně musel projít znovu).
 */

import { promises as dns } from "node:dns";
import net from "node:net";

export function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return true;
  const [a, b] = parts;
  if (a === 10) return true;                       // RFC 1918
  if (a === 127) return true;                      // loopback
  if (a === 0) return true;                        // unspecified
  if (a === 169 && b === 254) return true;         // link-local
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC 1918
  if (a === 192 && b === 168) return true;          // RFC 1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true;                        // multicast + reserved
  return false;
}

export function isPrivateIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fe80:")) return true; // link-local
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // unique-local
  if (lower.startsWith("ff")) return true; // multicast
  // IPv4-mapped IPv6: `::ffff:192.168.1.1` — délegujeme na IPv4 logiku
  if (lower.startsWith("::ffff:")) {
    const v4 = lower.slice(7);
    if (net.isIPv4(v4)) return isPrivateIPv4(v4);
  }
  return false;
}

export interface UrlSafetyResult {
  ok: boolean;
  reason?: string;
}

/**
 * Ověří, že URL je bezpečná pro server-side fetch:
 *   1) `http://` nebo `https://` (žádné `file:`, `data:`, `javascript:`, `ftp:`).
 *   2) Standardní porty (80/443) nebo unspecified — žádné vlastní porty.
 *   3) Hostname → DNS resolve, ALL adresy musí být veřejné.
 *
 * Volání z hot path: max ~10× za request, DNS lookup je side-effect.
 */
export async function isUrlSafe(urlStr: string): Promise<UrlSafetyResult> {
  let u: URL;
  try {
    u = new URL(urlStr);
  } catch {
    return { ok: false, reason: "Neplatná URL." };
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    return { ok: false, reason: "Povoleno jen http/https." };
  }

  // Vlastní port = potenciální obcházení firewallu (např. interní service na :8080).
  // Default 80/443 je OK; explicitní `:80` / `:443` taky.
  if (u.port && u.port !== "80" && u.port !== "443") {
    return { ok: false, reason: "Nestandardní port není povolen." };
  }

  const host = u.hostname;
  if (!host) return { ok: false, reason: "Chybí hostname." };

  // Pokud je host už IP (URL `http://192.168.x.x/`), validujeme rovnou bez DNS.
  if (net.isIPv4(host)) {
    if (isPrivateIPv4(host)) {
      return { ok: false, reason: "Privátní IP není povolena." };
    }
    return { ok: true };
  }
  if (net.isIPv6(host)) {
    if (isPrivateIPv6(host)) {
      return { ok: false, reason: "Privátní IP není povolena." };
    }
    return { ok: true };
  }

  // DNS resolve — odmítneme, pokud kterákoli adresa míří do privátního rozsahu
  // (DNS round-robin se směsí by jinak prošel "většinou").
  try {
    const addrs = await dns.lookup(host, { all: true });
    if (addrs.length === 0) return { ok: false, reason: "DNS nevrátilo žádnou adresu." };
    for (const { address, family } of addrs) {
      if (family === 4 && isPrivateIPv4(address)) {
        return { ok: false, reason: "Hostname ukazuje do privátního rozsahu." };
      }
      if (family === 6 && isPrivateIPv6(address)) {
        return { ok: false, reason: "Hostname ukazuje do privátního rozsahu." };
      }
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "DNS lookup selhal." };
  }
}
