import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyOtp } from "@/lib/otp";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import bcrypt from "bcryptjs";
import { z } from "zod";

const schema = z.object({
  email: z.string().email(),
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit reset code."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password must be 72 characters or fewer.")
    .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Password must include at least one letter and one number."),
});

export async function POST(req: Request) {
  try {
    const body = schema.parse(await req.json());
    const email = body.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return NextResponse.json({ error: "Invalid or expired reset code. Please request a new code." }, { status: 400 });
    }

    const result = await verifyOtp(user.id, "PASSWORD_RESET", body.otp);
    if (!result.ok) {
      const messages: Record<string, string> = {
        OTP_NOT_FOUND: "Invalid or expired reset code. Please request a new code.",
        OTP_EXPIRED: "This reset code has expired. Please request a new code.",
        OTP_LOCKED: "Too many incorrect attempts. Please request a new code.",
        OTP_INVALID: "Incorrect reset code. Please check and try again.",
      };
      const status = result.reason === "OTP_LOCKED" ? 429 : 400;
      return NextResponse.json({ error: messages[result.reason] || "Password reset failed.", code: result.reason }, { status });
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        failedLogins: 0,
        lockedUntil: null,
        // An administrator block (status LOCKED) must stay in place until the
        // admin unfreezes the user, so a password reset never reactivates it.
        // Proving control of the inbox also confirms the email address.
        emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
      },
    });

    await audit({
      actorId: user.id,
      actorRole: user.role,
      action: "PASSWORD_RESET_COMPLETED",
      entityType: "User",
      entityId: user.id,
      details: { email: user.email, accountBlocked: user.status !== "ACTIVE" },
    });
    await notify(
      user.id,
      "SECURITY",
      "Password changed",
      "Your password was reset using an email verification code. If you did not do this, contact support immediately."
    );

    return NextResponse.json({
      ok: true,
      message: "Your password has been reset. You can now sign in with your new password.",
    });
  } catch (e: any) {
    if (e?.name === "ZodError") {
      return NextResponse.json({ error: e.issues?.[0]?.message || "Invalid input." }, { status: 400 });
    }
    console.error(e);
    return NextResponse.json({ error: "Password reset failed." }, { status: 500 });
  }
}
