import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { z } from "zod";

const schema = z.object({
  action: z.enum(["FREEZE", "UNFREEZE"]),
  reason: z.string().trim().max(300).optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  if (id === user.id) {
    return NextResponse.json({ error: "You cannot change your own access status." }, { status: 400 });
  }

  let body: z.infer<typeof schema>;
  try {
    body = schema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  }

  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true, status: true, role: true } });
  if (!target) return NextResponse.json({ error: "User not found." }, { status: 404 });

  const freeze = body.action === "FREEZE";
  const reason = freeze ? (body.reason?.trim() || null) : null;
  const updated = await prisma.user.update({
    where: { id },
    data: freeze
      ? { status: "LOCKED", lockedUntil: null, frozenReason: reason }
      : { status: "ACTIVE", failedLogins: 0, lockedUntil: null, frozenReason: null },
    select: { id: true, email: true, status: true, frozenReason: true },
  });

  await audit({
    actorId: user.id,
    actorRole: user.role,
    action: freeze ? "ADMIN_USER_FROZEN" : "ADMIN_USER_UNFROZEN",
    entityType: "User",
    entityId: id,
    details: { email: target.email, previousStatus: target.status, status: updated.status, reason: reason || undefined },
  });
  await notify(
    id,
    "ACCOUNT",
    freeze ? "Account blocked" : "Account restored",
    freeze
      ? `Your online banking account has been blocked by an administrator.${reason ? ` Reason: ${reason}.` : ""} Sign-in, active sessions and banking services are disabled until your access is restored. Please contact support for help.`
      : "Your online banking access has been restored by an administrator. You can sign in and use banking services again.",
  );

  return NextResponse.json({ user: updated });
}
