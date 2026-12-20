import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { audit } from "@/lib/audit";
import bcrypt from "bcryptjs";
import { z } from "zod";

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });

export async function POST(req: Request) {
  try {
    const body = schema.parse(await req.json());
    const user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (!user) return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    if (user.status !== "ACTIVE") return NextResponse.json({ error: "Account is locked. Contact support." }, { status: 403 });
    const ok = await bcrypt.compare(body.password, user.passwordHash);
    if (!ok) {
      const failed = user.failedLogins + 1;
      await prisma.user.update({ where: { id: user.id }, data: { failedLogins: failed, status: failed >= 5 ? "LOCKED" : "ACTIVE" } });
      await audit({ actorId: user.id, actorRole: user.role, action: "LOGIN_FAILED", entityType: "User", entityId: user.id, details: { failedLogins: failed } });
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }
    if (user.role === "CUSTOMER" && !user.emailVerifiedAt) {
      return NextResponse.json({
        error: "Please verify your email address before signing in. We can send you a new verification code.",
        code: "EMAIL_NOT_VERIFIED",
        email: user.email,
      }, { status: 403 });
    }
    await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0 } });
    await createSession(user.id);
    await audit({ actorId: user.id, actorRole: user.role, action: "LOGIN_SUCCESS", entityType: "User", entityId: user.id });
    return NextResponse.json({ user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role } });
  } catch (e: any) {
    if (e?.name === "ZodError") return NextResponse.json({ error: "Invalid input." }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}
