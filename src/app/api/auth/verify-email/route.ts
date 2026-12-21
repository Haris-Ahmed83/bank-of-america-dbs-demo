import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession, accountBlockedMessage } from "@/lib/auth";
import { verifyOtp } from "@/lib/otp";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { z } from "zod";

const schema = z.object({
  email: z.string().email(),
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

export async function POST(req: Request) {
  try {
    const body = schema.parse(await req.json());
    const email = body.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return NextResponse.json({ error: "Invalid or expired verification code." }, { status: 400 });
    }
    if (user.status !== "ACTIVE") {
      return NextResponse.json(
        { error: accountBlockedMessage(user.frozenReason), code: "ACCOUNT_BLOCKED" },
        { status: 403 },
      );
    }
    if (user.emailVerifiedAt) {
      await createSession(user.id);
      return NextResponse.json({ ok: true, alreadyVerified: true, user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role } });
    }

    const result = await verifyOtp(user.id, "EMAIL_VERIFY", body.otp);
    if (!result.ok) {
      const messages: Record<string, string> = {
        OTP_NOT_FOUND: "Invalid or expired verification code. Please request a new code.",
        OTP_EXPIRED: "This verification code has expired. Please request a new code.",
        OTP_LOCKED: "Too many incorrect attempts. Please request a new code.",
        OTP_INVALID: "Incorrect verification code. Please check and try again.",
      };
      const status = result.reason === "OTP_LOCKED" ? 429 : 400;
      return NextResponse.json({ error: messages[result.reason] || "Verification failed.", code: result.reason }, { status });
    }

    const updated = await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    await audit({
      actorId: user.id,
      actorRole: user.role,
      action: "EMAIL_VERIFIED",
      entityType: "User",
      entityId: user.id,
      details: { email: user.email },
    });
    await notify(user.id, "SECURITY", "Email verified", "Your email address has been verified successfully.");
    await createSession(user.id);

    return NextResponse.json({
      ok: true,
      user: { id: updated.id, email: updated.email, fullName: updated.fullName, role: updated.role },
    });
  } catch (e: any) {
    if (e?.name === "ZodError") {
      return NextResponse.json({ error: e.issues?.[0]?.message || "Invalid input." }, { status: 400 });
    }
    console.error(e);
    return NextResponse.json({ error: "Verification failed." }, { status: 500 });
  }
}
