import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession, accountBlockedMessage } from "@/lib/auth";
import { audit } from "@/lib/audit";
import bcrypt from "bcryptjs";
import { z } from "zod";

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
const MAX_FAILED_ATTEMPTS = 3;
const LOCK_MINUTES = 3;

function formatWait(totalSeconds: number) {
  const safe = Math.max(1, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function temporaryLockResponse(lockedUntil: Date) {
  const retryAfter = Math.max(1, Math.ceil((lockedUntil.getTime() - Date.now()) / 1000));
  return NextResponse.json(
    {
      error: `Too many failed login attempts. Please try again in ${formatWait(retryAfter)}.`,
      code: "TEMP_LOCKED",
      retryAfter,
      lockedUntil: lockedUntil.toISOString(),
    },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}

export async function POST(req: Request) {
  try {
    const body = schema.parse(await req.json());
    const user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (!user) return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });

    // An administrator can block the whole online-banking account (status LOCKED).
    // Only reveal the block (and its reason) to someone who knows the password.
    if (user.status !== "ACTIVE") {
      const ok = await bcrypt.compare(body.password, user.passwordHash);
      if (!ok) {
        return NextResponse.json(
          { error: "Invalid email or password.", code: "INVALID_CREDENTIALS" },
          { status: 401 },
        );
      }
      return NextResponse.json(
        { error: accountBlockedMessage(user.frozenReason), code: "ACCOUNT_BLOCKED" },
        { status: 403 },
      );
    }

    // A temporary lock (3 wrong passwords) lasts 3 minutes and then clears itself.
    const now = new Date();
    let failedLogins = user.failedLogins;
    if (user.lockedUntil) {
      if (user.lockedUntil.getTime() > now.getTime()) {
        return temporaryLockResponse(user.lockedUntil);
      }
      failedLogins = 0;
      await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
    }

    const ok = await bcrypt.compare(body.password, user.passwordHash);
    if (!ok) {
      const failed = failedLogins + 1;
      if (failed >= MAX_FAILED_ATTEMPTS) {
        const lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
        await prisma.user.update({ where: { id: user.id }, data: { failedLogins: failed, lockedUntil } });
        await audit({
          actorId: user.id,
          actorRole: user.role,
          action: "LOGIN_FAILED",
          entityType: "User",
          entityId: user.id,
          details: { failedLogins: failed, temporarilyLockedUntil: lockedUntil.toISOString() },
        });
        return temporaryLockResponse(lockedUntil);
      }
      await prisma.user.update({ where: { id: user.id }, data: { failedLogins: failed, lockedUntil: null } });
      await audit({
        actorId: user.id,
        actorRole: user.role,
        action: "LOGIN_FAILED",
        entityType: "User",
        entityId: user.id,
        details: { failedLogins: failed },
      });
      const attemptsLeft = MAX_FAILED_ATTEMPTS - failed;
      return NextResponse.json(
        {
          error: `Invalid email or password. ${attemptsLeft} attempt${attemptsLeft === 1 ? "" : "s"} left before a ${LOCK_MINUTES}-minute lock.`,
          code: "INVALID_CREDENTIALS",
          attemptsLeft,
        },
        { status: 401 },
      );
    }

    await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
    if (user.role === "CUSTOMER" && !user.emailVerifiedAt) {
      return NextResponse.json({
        error: "Please verify your email address before signing in. We can send you a new verification code.",
        code: "EMAIL_NOT_VERIFIED",
        email: user.email,
      }, { status: 403 });
    }
    await createSession(user.id);
    await audit({ actorId: user.id, actorRole: user.role, action: "LOGIN_SUCCESS", entityType: "User", entityId: user.id });
    return NextResponse.json({ user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role } });
  } catch (e: any) {
    if (e?.name === "ZodError") return NextResponse.json({ error: "Invalid input." }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}
