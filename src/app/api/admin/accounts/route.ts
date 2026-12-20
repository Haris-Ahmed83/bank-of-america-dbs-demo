import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { avatarUrlFor } from "@/lib/avatar";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const accounts = await prisma.cbsAccount.findMany({ orderBy: { createdAt: "desc" } });
  const userIds = Array.from(new Set(accounts.map((a) => a.userId).filter(Boolean))) as string[];
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, fullName: true, email: true, cnic: true, avatarPath: true, updatedAt: true },
      })
    : [];
  const byId = new Map(users.map((u) => [u.id, u]));
  const items = accounts.map((a) => {
    const u = a.userId ? byId.get(a.userId) || null : null;
    return {
      ...a,
      user: u ? {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        cnic: u.cnic,
        avatarUrl: u.avatarPath ? avatarUrlFor(u.id, u.updatedAt) : null,
      } : null,
    };
  });
  return NextResponse.json({ accounts: items });
}
