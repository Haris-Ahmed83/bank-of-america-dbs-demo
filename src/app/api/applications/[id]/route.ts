import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { avatarUrlFor } from "@/lib/avatar";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const app = await prisma.accountApplication.findUnique({
    where: { id },
    include: {
      documents: true,
      reviews: { include: { reviewer: { select: { fullName: true, role: true } } }, orderBy: { createdAt: 'desc' } },
      statusHistory: { orderBy: { createdAt: 'desc' } },
      user: { select: { avatarPath: true, updatedAt: true } },
    },
  });
  if (!app) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (user.role === 'CUSTOMER' && app.userId !== user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { user: applicant, ...rest } = app;
  return NextResponse.json({
    application: {
      ...rest,
      avatarUrl: applicant?.avatarPath ? avatarUrlFor(app.userId, applicant.updatedAt) : null,
    },
  });
}
