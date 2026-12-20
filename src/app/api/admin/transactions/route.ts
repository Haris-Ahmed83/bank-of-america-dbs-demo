import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") || "").trim();
  const type = sp.get("type") || "ALL";
  const status = sp.get("status") || "ALL";

  const where: Prisma.CbsTransactionWhereInput = {};
  if (type !== "ALL") where.type = type;
  if (status !== "ALL") where.status = status;
  if (q) {
    where.OR = [
      { reference: { contains: q } },
      { description: { contains: q } },
      { fromAccount: { is: { accountNumber: { contains: q } } } },
      { toAccount: { is: { accountNumber: { contains: q } } } },
    ];
  }

  const items = await prisma.cbsTransaction.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      fromAccount: { select: { accountNumber: true } },
      toAccount: { select: { accountNumber: true } },
    },
  });
  return NextResponse.json({ items });
}
