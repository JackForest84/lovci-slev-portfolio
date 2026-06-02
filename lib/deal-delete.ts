import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

/**
 * Smaže deal a ATOMICKY dorovná všechny denormalizované countery na `User`,
 * které by jinak po kaskádovém DELETE zůstaly nafouknuté:
 *   - autor dealu:        `User.dealsCount`   −1
 *   - každý hlasující:    `User.votesCount`   −1   (Vote má `@@unique[userId,dealId]` → 1 hlas/uživatel)
 *   - každý komentující:  `User.commentsCount` −N   (N = počet jeho komentářů u dealu)
 *
 * Kaskáda v DB smaže samotné `Vote`/`Comment`/`Favorite` řádky
 * (`onDelete: Cascade`); tato funkce řeší jen agregáty na `User`, které DB
 * sama neudržuje. Countery se zachycují PŘED smazáním (cascade je odstraní).
 *
 * Jeden zdroj pravdy pro mazání dealu — volá `DELETE /api/deals/[id]`
 * (autor/moderátor) i moderační fronta (`/api/admin/moderation/[id]`).
 *
 * Pozn.: XP/badges se při mazání dealu zatím NErevertují (záměrná jednoduchost,
 * viz `lib/gamification`). Zde řešíme jen `*_count` invarianty.
 */
export async function deleteDealAndReconcileCounters(
  dealId: string,
  authorId: string,
): Promise<void> {
  // Zachytit dotčené uživatele dřív, než je kaskáda smaže.
  const [voters, commentGroups] = await Promise.all([
    prisma.vote.findMany({ where: { dealId }, select: { userId: true } }),
    prisma.comment.groupBy({
      by: ["userId"],
      where: { dealId },
      _count: { _all: true },
    }),
  ]);

  const voterIds = voters.map((v) => v.userId);

  const ops: Prisma.PrismaPromise<unknown>[] = [];

  // 1 hlas/uživatel → uniformní −1, jedním `updateMany`.
  if (voterIds.length > 0) {
    ops.push(
      prisma.user.updateMany({
        where: { id: { in: voterIds } },
        data: { votesCount: { decrement: 1 } },
      }),
    );
  }

  // Komentářů může být víc na uživatele → decrement o jeho počet.
  for (const g of commentGroups) {
    ops.push(
      prisma.user.update({
        where: { id: g.userId },
        data: { commentsCount: { decrement: g._count._all } },
        select: { id: true },
      }),
    );
  }

  // Autor dealu.
  ops.push(
    prisma.user.update({
      where: { id: authorId },
      data: { dealsCount: { decrement: 1 } },
      select: { id: true },
    }),
  );

  // Nakonec samotný deal — kaskáda smaže Vote/Comment/Favorite/Image/…
  ops.push(prisma.deal.delete({ where: { id: dealId } }));

  await prisma.$transaction(ops);
}
