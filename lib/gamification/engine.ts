/**
 * Gamifikační engine — DB operace pro XP a badges.
 *
 * **Defenzivní princip**: gamifikace NIKDY nesmí shodit primary action
 * (deal create, vote, comment). Všechna engine volání by měla být wrapped
 * v `try/catch` v call site (nebo použít `awardXpSafe()` který sám swallow-uje).
 *
 * **Vyřazení uživatelé**: každá public funkce začíná check `excludedFromGamification`.
 * Pokud true, funkce no-op return (žádné XP, žádné badges, žádný leaderboard).
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  TITLES,
  titleForXp,
  XP,
  TEMPERATURE_MILESTONES,
  DEAL_COUNT_BADGES,
  COMMENT_COUNT_BADGES,
  FOUNDER_LIMIT,
  type BadgeKey,
} from "./constants";

/* ───────── Helper: skip excluded users ───────── */

async function isExcluded(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { excludedFromGamification: true },
  });
  return user?.excludedFromGamification ?? false;
}

/* ───────── XP udělování ───────── */

export interface AwardXpInput {
  userId: string;
  amount: number;
  reason: string;
  contextType?: string;
  contextId?: string;
  /** Pokud true, použije se Prisma transaction client místo globálního `prisma`.
   *  Předáváno z volajícího pro atomicity (např. v `prisma.$transaction(...)`). */
  tx?: Prisma.TransactionClient;
}

/**
 * Udělí XP uživateli + recompute level. **Idempotence není garantovaná** —
 * stejný `reason + contextId` lze udělit vícekrát. Volající si musí hlídat
 * (např. teplotní milestone udělit jen jednou — viz `awardTemperatureMilestone`).
 *
 * Vrací `{xp, level}` po updatu, nebo `null` pokud user je excluded.
 */
export async function awardXp(input: AwardXpInput): Promise<{ xp: number; level: string } | null> {
  const { userId, amount, reason, contextType, contextId, tx } = input;
  const db = tx ?? prisma;

  if (await isExcluded(userId)) return null;

  // Když jsme uvnitř transakce (tx předán volajícím), nelze nested $transaction —
  // posíláme operace přímo na tx clientu. Když ne, použijeme vlastní $transaction
  // pro atomicity (XpTransaction insert + User.xp increment musí jít spolu).
  let updatedUser: { xp: number; level: string };
  if (tx) {
    await tx.xpTransaction.create({
      data: { userId, amount, reason, contextType, contextId },
    });
    updatedUser = await tx.user.update({
      where: { id: userId },
      data: { xp: { increment: amount } },
      select: { xp: true, level: true },
    });
  } else {
    [, updatedUser] = await prisma.$transaction([
      prisma.xpTransaction.create({
        data: { userId, amount, reason, contextType, contextId },
      }),
      prisma.user.update({
        where: { id: userId },
        data: { xp: { increment: amount } },
        select: { xp: true, level: true },
      }),
    ]);
  }

  // Recompute level (denormalizované pole) — pokud se změnil, update.
  const newLevel = titleForXp(updatedUser.xp).key;
  if (newLevel !== updatedUser.level) {
    await db.user.update({
      where: { id: userId },
      data: { level: newLevel },
    });
    updatedUser.level = newLevel;
  }

  return updatedUser;
}

/**
 * Wrapper: zachytí všechny chyby a loguje je, ale nikdy nehodí výjimku.
 * Použití v API hooks — gamifikace nesmí shodit primary action.
 */
export async function awardXpSafe(input: AwardXpInput): Promise<void> {
  try {
    await awardXp(input);
  } catch (err) {
    console.error("[gamification] awardXp failed:", err, "input:", { ...input, tx: undefined });
  }
}

/* ───────── Badges ───────── */

export interface AwardBadgeInput {
  userId: string;
  badgeKey: BadgeKey;
  context?: Prisma.InputJsonValue;
  tx?: Prisma.TransactionClient;
}

/**
 * Udělí badge — idempotentní přes `@@unique([userId, badgeKey])`. Když user
 * už badge má, P2002 se zachytí a vrátí `false` (nebyl udělen).
 */
export async function awardBadge(input: AwardBadgeInput): Promise<boolean> {
  const { userId, badgeKey, context, tx } = input;
  const db = tx ?? prisma;

  if (await isExcluded(userId)) return false;

  try {
    await db.userBadge.create({
      data: { userId, badgeKey, context },
    });
    return true;
  } catch (err) {
    // P2002 = už ten badge má → idempotent, vrátíme false bez chyby.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return false;
    }
    throw err;
  }
}

export async function awardBadgeSafe(input: AwardBadgeInput): Promise<void> {
  try {
    await awardBadge(input);
  } catch (err) {
    console.error("[gamification] awardBadge failed:", err, "input:", { ...input, tx: undefined });
  }
}

/* ───────── Hooks pro existující API actions ───────── */

/**
 * Po publikaci dealu: udělí XP autorovi + zkontroluje deal-count badges.
 * `authorId` může být null (feed import bez lidského autora) — pak no-op.
 *
 * Plus: **Lovec Zakladatel** auto-award (FCFS, limit `FOUNDER_LIMIT`).
 * Pokud je tohle uživatelův první publikovaný deal a v DB je < 25 zakladatelů,
 * dostane badge `lovec_zakladatel`. Idempotence přes `@@unique([userId, badgeKey])`.
 */
export async function onDealPublished(authorId: string | null, dealId: string): Promise<void> {
  if (!authorId) return;
  if (await isExcluded(authorId)) return;

  await awardXpSafe({
    userId: authorId,
    amount: XP.DEAL_PUBLISHED,
    reason: "deal_published",
    contextType: "deal",
    contextId: dealId,
  });

  // Spočítat deal count a udělit milestone badges (idempotentně).
  const dealCount = await prisma.deal.count({
    where: { userId: authorId, isPublished: true },
  });
  for (const { count, badge } of DEAL_COUNT_BADGES) {
    if (dealCount >= count) {
      await awardBadgeSafe({ userId: authorId, badgeKey: badge, context: { dealCount } });
    }
  }

  // Lovec Zakladatel — pouze pokud je to 1. publikovaný deal a globální limit
  // ještě nebyl dosažen. Race-condition mezi `count` a `awardBadge` je OK:
  // `@@unique([userId, badgeKey])` zabrání duplicitě pro stejného usera, a u
  // "kdo je 25. zakladatel" je trochu závislé na timingu (~1ms okno) — pokud
  // by ve velmi nepravděpodobném scénáři proběhly 2 award současně a obě se
  // vejdou do limitu+1, je to akceptovatelné (max 1 over-limit, ne race-bomb).
  if (dealCount === 1) {
    const founderCount = await prisma.userBadge.count({
      where: { badgeKey: "lovec_zakladatel" },
    });
    if (founderCount < FOUNDER_LIMIT) {
      await awardBadgeSafe({
        userId: authorId,
        badgeKey: "lovec_zakladatel",
        context: { rank: founderCount + 1, dealId, dealCount: 1 },
      });
    }
  }
}

/**
 * Po hlasu na deal: udělí XP voterovi (za up-vote) + autorovi dealu (±1 podle
 * směru) + zkontroluje teplotní milestone.
 *
 * `value`:  +1 (upvote) → autor +1 XP, voter +1 XP
 *           -1 (downvote) → autor -1 XP, voter NIC (anti-farming)
 * `temperature`: aktuální teplota dealu PO započítání hlasu
 */
export async function onDealVoted(
  dealAuthorId: string,
  voterId: string,
  dealId: string,
  value: 1 | -1,
  temperature: number,
): Promise<void> {
  // Self-vote nikdo neodměňuje (i kdyby to UI dovolilo).
  if (dealAuthorId === voterId) return;

  // ── Anti-farming ────────────────────────────────────────────────────────
  // XP za hlas se uděluje JEN JEDNOU per (voter, deal). Bez toho uživatel
  // cyklením hlasu (+1 → zrušit → +1, příp. +1 ↔ −1) farmí XP donekonečna —
  // toggle-off smaže Vote řádek a další hlas se počítá jako nový. Idempotenci
  // hlídáme read-checkem; tvrdou DB záruku (`@@unique`) lze doplnit migrací
  //. Race mezi check-a-insert je u sekvenčního togglování
  // jednoho uživatele neproveditelná.

  // Voter award — jen za up-vote a jen poprvé pro tento deal.
  if (value === 1) {
    const alreadyCast = await prisma.xpTransaction.findFirst({
      where: { userId: voterId, reason: "vote_cast", contextType: "deal", contextId: dealId },
      select: { id: true },
    });
    if (!alreadyCast) {
      await awardXpSafe({
        userId: voterId,
        amount: XP.VOTE_CAST,
        reason: "vote_cast",
        contextType: "deal",
        contextId: dealId,
      });
    }
  }

  // Author award — pokud je excluded, zbytek funkce (i temperature milestones)
  // se přeskočí — vyloučení autori nedostávají žádné XP ani badges.
  if (await isExcluded(dealAuthorId)) return;

  // Každý hlasující ovlivní XP autora nejvýš jednou per deal (první hlas
  // „zamkne" směr; pozdější přepnutí XP nemění — projekt nedělá compensating
  // entries, viz schema XpTransaction). Marker: contextType="vote", contextId
  // identifikuje konkrétní pár (voter, deal).
  const voterMarker = `${voterId}:${dealId}`;
  const authorAlready = await prisma.xpTransaction.findFirst({
    where: { userId: dealAuthorId, contextType: "vote", contextId: voterMarker },
    select: { id: true },
  });
  if (!authorAlready) {
    await awardXpSafe({
      userId: dealAuthorId,
      amount: value === 1 ? XP.DEAL_UPVOTED : XP.DEAL_DOWNVOTED,
      reason: value === 1 ? "deal_upvoted" : "deal_downvoted",
      contextType: "vote",
      contextId: voterMarker,
    });
  }

  // Teplotní milestone: kontrolujeme, jestli teplota právě překročila práh.
  // Idempotentně přes `awardBadge` (badge už má → P2002 → false → žádné XP).
  for (const { temp, xp, badge } of TEMPERATURE_MILESTONES) {
    if (temperature >= temp) {
      const granted = await awardBadge({ userId: dealAuthorId, badgeKey: badge, context: { dealId, temperature } });
      if (granted) {
        // Badge byl právě uděleny → zároveň první XP odměna za milestone.
        await awardXpSafe({
          userId: dealAuthorId,
          amount: xp,
          reason: `deal_temp_${temp}`,
          contextType: "deal",
          contextId: dealId,
        });

        // Bonus: "Bleskový zásah" — deal dosáhl 5°+ za <24 h od vytvoření.
        if (temp >= 5) {
          const deal = await prisma.deal.findUnique({
            where: { id: dealId },
            select: { createdAt: true },
          });
          if (deal && Date.now() - deal.createdAt.getTime() < 24 * 60 * 60 * 1000) {
            await awardBadgeSafe({
              userId: dealAuthorId,
              badgeKey: "bleskovy_zasah",
              context: { dealId, temperature, hoursSinceCreate: (Date.now() - deal.createdAt.getTime()) / 3600_000 },
            });
          }
        }
      }
    }
  }
}

/**
 * Po hlasu na komentář: ±XP autorovi (analogicky `onDealVoted`).
 *
 * Self-vote NEodměňujeme (filtrováno na úrovni API před voláním engine).
 * Down-vote pro voter-a NEodměňujeme (anti-farming, parita s deal voting).
 *
 * Volá se z `/api/comments/[id]/vote` po atomickém update score/voteCount.
 */
export async function onCommentVoted(
  commentAuthorId: string,
  voterId: string,
  commentId: string,
  value: 1 | -1,
): Promise<void> {
  if (commentAuthorId === voterId) return;

  // Anti-farming: stejně jako u deal voting se XP uděluje jen jednou per
  // (voter, comment) — viz onDealVoted. Bez toho lze farmit přepínáním hlasu.

  // Voter award — jen za up-vote (parita s deal voting), jen poprvé.
  if (value === 1) {
    const alreadyCast = await prisma.xpTransaction.findFirst({
      where: { userId: voterId, reason: "comment_vote_cast", contextType: "comment", contextId: commentId },
      select: { id: true },
    });
    if (!alreadyCast) {
      await awardXpSafe({
        userId: voterId,
        amount: XP.VOTE_CAST,
        reason: "comment_vote_cast",
        contextType: "comment",
        contextId: commentId,
      });
    }
  }

  if (await isExcluded(commentAuthorId)) return;

  // Každý hlasující ovlivní XP autora komentáře nejvýš jednou (marker
  // contextType="comment_vote", odlišuje od comment_created).
  const voterMarker = `${voterId}:${commentId}`;
  const authorAlready = await prisma.xpTransaction.findFirst({
    where: { userId: commentAuthorId, contextType: "comment_vote", contextId: voterMarker },
    select: { id: true },
  });
  if (!authorAlready) {
    await awardXpSafe({
      userId: commentAuthorId,
      amount: value === 1 ? XP.COMMENT_UPVOTED : XP.COMMENT_DOWNVOTED,
      reason: value === 1 ? "comment_upvoted" : "comment_downvoted",
      contextType: "comment_vote",
      contextId: voterMarker,
    });
  }
}

/**
 * Po vytvoření komentáře: +XP + comment-count badge.
 */
export async function onCommentCreated(authorId: string, commentId: string): Promise<void> {
  if (await isExcluded(authorId)) return;

  await awardXpSafe({
    userId: authorId,
    amount: XP.COMMENT_CREATED,
    reason: "comment_created",
    contextType: "comment",
    contextId: commentId,
  });

  const commentCount = await prisma.comment.count({ where: { userId: authorId } });
  for (const { count, badge } of COMMENT_COUNT_BADGES) {
    if (commentCount >= count) {
      await awardBadgeSafe({ userId: authorId, badgeKey: badge, context: { commentCount } });
    }
  }
}

/* ───────── Backfill helpers ───────── */

/**
 * Recompute User.xp + User.level z XpTransaction sum.
 * Použito v backfill skriptu po hromadném vložení transakcí.
 */
export async function recomputeUserXp(userId: string): Promise<void> {
  const sum = await prisma.xpTransaction.aggregate({
    where: { userId },
    _sum: { amount: true },
  });
  const xp = sum._sum.amount ?? 0;
  const level = titleForXp(xp).key;
  await prisma.user.update({
    where: { id: userId },
    data: { xp, level },
  });
}

/** Re-export `TITLES` pro convenient import jednou cestou. */
export { TITLES };
