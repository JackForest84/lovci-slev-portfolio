import { cookies } from "next/headers";
import { jwtVerify } from "jose";
import { prisma } from "./prisma";

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET environment variable is required. Set it in .env file.");
}
const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET);

export type Role = "USER" | "MODERATOR" | "ADMIN";

export interface SessionUser {
  id: string;
  name: string;
  username: string;
  email: string;
  role: Role;
  avatarUrl: string | null;
  /** Vyloučení z analytics + gamifikace (interní bot účet atd.). Konzumenti:
   *  `lib/analytics-filter.ts`, `lib/gamification/engine.ts`. */
  excludedFromGamification: boolean;
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("session_token")?.value;
  if (!token) return null;

  try {
    const verified = await jwtVerify(token, JWT_SECRET);
    const userId = verified.payload.userId as string;
    const sessionId = verified.payload.sessionId as string;
    void userId;

    // Optional but secure: Check if session actually exists in DB
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      include: { user: true }
    });

    if (!session || session.expiresAt < new Date()) {
      return null;
    }

    // SECURITY: pokud byl user banován PO vytvoření této session, login by
    // ho zastavil, ale existující JWT cookie ne. Tady to dorovnáváme — kdo má
    // `isBanned: true`, ten nezíská přístup ani s platnou session.
    //
    // **Důležitý fix (2026-05-11)**: dříve `getCurrentUser` kontroloval jen
    // `expiresAt`, takže banovaný user mohl dál používat web 7 dní (do
    // přirozeného expiry session). Audit case: uživatel banován 9. 5., dál
    // hlasoval + přidal 3 dealy 11. 5..
    if (session.user.isBanned) {
      return null;
    }

    // Sliding refresh — prodlouží `expiresAt` o `maxAgeDays`, pokud zbývá
    // málo času. Cílem je, aby aktivní uživatel nedostal logout uprostřed
    // sezení (FB/GitHub pattern), ale neaktivní účty se po `maxAgeDays` smazaly.
    //
    // Threshold scaluje s délkou session, aby se 1-day session nerefreshovala
    // na každém requestu:
    //   1d session  → refresh když zbývá < 6 h  (čtvrtina)
    //   2d session  → refresh když zbývá < 12 h (čtvrtina)
    //   30d session → refresh když zbývá < 24 h (cap)
    // Jeden DB write per session za 6–24 h aktivity — overhead zanedbatelný.
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const refreshThresholdMs = Math.min(
      ONE_DAY_MS,
      (session.maxAgeDays * ONE_DAY_MS) / 4,
    );
    const msToExpire = session.expiresAt.getTime() - Date.now();
    if (msToExpire < refreshThresholdMs && msToExpire > 0) {
      const newExpiresAt = new Date(Date.now() + session.maxAgeDays * ONE_DAY_MS);
      // Best-effort — pokud refresh selže, user dostane logout dříve než ideální,
      // ale není to bug. Catch silently.
      prisma.session
        .update({ where: { id: sessionId }, data: { expiresAt: newExpiresAt } })
        .catch(() => {});
    }

    return {
      id: session.user.id,
      name: session.user.displayName || session.user.username,
      username: session.user.username,
      email: session.user.email,
      role: session.user.role as Role,
      avatarUrl: session.user.avatarUrl,
      excludedFromGamification: session.user.excludedFromGamification,
    };
  } catch {
    return null; // Token je neplatný nebo expiroval
  }
}
