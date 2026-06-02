/**
 * Autorizační helpery — jeden zdroj pravdy pro role checking.
 *
 * Role hierarchie (vyšší zahrnuje nižší práva):
 *   USER        — běžný uživatel
 *   MODERATOR   — má přístup do admin centra (omezeně):
 *                  - moderation queue (approve / delete / dismiss)
 *                  - allowlist CRUD
 *                  - mazat cizí komentáře a dealy (moderace obsahu)
 *                  - prohlížet reporty
 *                  NEmá: správa uživatelských rolí, analytics history,
 *                  interní ingest, robot candidates (řešeno jen adminem)
 *   ADMIN       — plný přístup (vše výše + user mgmt + system settings)
 *
 * Použití:
 *   import { isAdmin, isModerator } from "@/lib/authz";
 *   if (!isModerator(user)) return 403;
 */

import type { UserRole } from "@prisma/client";

export interface HasRole {
  role: UserRole | string;
}

/** True pro ADMIN role. */
export function isAdmin<T extends HasRole>(user: T | null | undefined): user is T {
  return !!user && user.role === "ADMIN";
}

/** True pro MODERATOR nebo ADMIN. Většina moderation endpointů. */
export function isModerator<T extends HasRole>(user: T | null | undefined): user is T {
  return !!user && (user.role === "ADMIN" || user.role === "MODERATOR");
}

/**
 * Obcházení profanity filtru — historicky bylo jen pro ADMIN (potřebuje
 * moderovat, citovat odhalený text). MODERATOR obchází také — stejný důvod.
 * Běžní uživatelé filtrem musí projít.
 */
export function bypassesProfanityFilter(user: HasRole | null | undefined): boolean {
  return !!user && (user.role === "ADMIN" || user.role === "MODERATOR");
}
