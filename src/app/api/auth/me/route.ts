import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { avatarUrlFor } from "@/lib/avatar";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ user: null }, { status: 200 });
  const full = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, email: true, fullName: true, role: true, phone: true, cnic: true, dob: true, address: true, avatarPath: true, emailVerifiedAt: true, createdAt: true, updatedAt: true },
  });
  if (!full) return NextResponse.json({ user: null }, { status: 200 });
  const { avatarPath, updatedAt, ...profile } = full;
  return NextResponse.json({
    user: {
      ...profile,
      avatarUrl: avatarPath ? avatarUrlFor(full.id, updatedAt) : null,
    },
  });
}
