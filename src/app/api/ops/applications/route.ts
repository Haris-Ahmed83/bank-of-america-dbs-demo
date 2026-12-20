import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["OPERATIONS", "ADMIN"].includes(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const items = await prisma.accountApplication.findMany({
    orderBy: { createdAt: "desc" },
    include: { documents: true, user: { select: { fullName: true, email: true } } },
  });
  return NextResponse.json({ items });
}