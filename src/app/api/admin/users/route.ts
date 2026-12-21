import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const [users, accountCounts] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        frozenReason: true,
        emailVerifiedAt: true,
        failedLogins: true,
        createdAt: true,
        _count: { select: { applications: true, beneficiaries: true } },
      },
    }),
    prisma.cbsAccount.groupBy({ by: ["userId"], _count: { _all: true } }),
  ]);

  const countMap = new Map(accountCounts.map((c) => [c.userId, c._count._all]));
  return NextResponse.json({
    users: users.map((u) => ({ ...u, accountsCount: countMap.get(u.id) ?? 0 })),
  });
}
