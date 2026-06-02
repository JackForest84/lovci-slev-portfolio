import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { dealIdParamSchema } from "@/lib/validators/interactions";
import { EXPIRED_THRESHOLD } from "@/lib/constants";

// POST — uživatel nahlašuje deal jako vypršelý.
// Jeden uživatel může nahlásit jen jednou (@@unique [userId, dealId]).
// Když počet dosáhne EXPIRED_THRESHOLD → Deal.isExpired = true.
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Pro nahlášení je nutné se přihlásit." },
        { status: 401 }
      );
    }

    const rawParams = await params;
    const parsed = dealIdParamSchema.safeParse(rawParams);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Neplatné ID dealu." },
        { status: 400 }
      );
    }
    const { id } = parsed.data;
    const deal = await prisma.deal.findUnique({
      where: { id },
      select: { id: true, userId: true, isExpired: true },
    });
    if (!deal) {
      return NextResponse.json({ error: "Deal nenalezen." }, { status: 404 });
    }
    if (deal.isExpired) {
      return NextResponse.json(
        { error: "Deal je už označen jako vypršelý.", isExpired: true },
        { status: 409 }
      );
    }
    // Autor si svůj deal „nahlašovat jako vypršelé" nemůže — má na to tlačítko „označit jako vypršelé" přes PATCH
    if (deal.userId === user.id) {
      return NextResponse.json(
        { error: "Nemůžeš nahlásit svůj vlastní deal. Použij tlačítko v editaci." },
        { status: 400 }
      );
    }

    try {
      await prisma.$transaction(async (tx) => {
        await tx.dealExpiredReport.create({
          data: { userId: user.id, dealId: deal.id },
        });

        // Přepočítej count a případně ho propiš do Deal.
        const count = await tx.dealExpiredReport.count({ where: { dealId: deal.id } });
        const shouldExpire = count >= EXPIRED_THRESHOLD;

        await tx.deal.update({
          where: { id: deal.id },
          data: {
            expiredReportsCount: count,
            ...(shouldExpire ? { isExpired: true } : {}),
          },
        });

        // Activity log — přes `tx`, ne přes `logActivityOp` helper (ten vrací
        // lazy PrismaPromise nad globálním prisma, což by uteklo mimo TX).
        await tx.userActivity.create({
          data: {
            userId: user.id,
            type: "DEAL_EXPIRE_REPORT",
            targetType: "Deal",
            targetId: deal.id,
            metadata: { reportsCount: count, triggeredExpiry: shouldExpire },
          },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return NextResponse.json(
          { error: "Tento deal jsi už jednou nahlásil.", alreadyReported: true },
          { status: 409 }
        );
      }
      throw error;
    }

    const fresh = await prisma.deal.findUnique({
      where: { id: deal.id },
      select: { expiredReportsCount: true, isExpired: true },
    });

    return NextResponse.json({
      success: true,
      reportsCount: fresh?.expiredReportsCount ?? 0,
      threshold: EXPIRED_THRESHOLD,
      isExpired: fresh?.isExpired ?? false,
    });
  } catch (error) {
    console.error("Report Expired Error:", error);
    return NextResponse.json({ error: "Interní chyba serveru." }, { status: 500 });
  }
}
