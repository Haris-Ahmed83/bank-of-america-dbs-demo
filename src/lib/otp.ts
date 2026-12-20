import { prisma } from "./prisma";
import bcrypt from "bcryptjs";

export async function createOtp(userId: string, purpose: "LOGIN" | "TRANSFER" | "EMAIL_VERIFY" | "PASSWORD_RESET", meta?: unknown) {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const codeHash = await bcrypt.hash(code, 8);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
  const otp = await prisma.otpCode.create({ data: { userId, purpose, codeHash, expiresAt, meta: meta ? JSON.stringify(meta) : null } });
  return { otpId: otp.id, code, expiresAt };
}

export async function verifyOtp(userId: string, purpose: string, code: string, metaMustMatch?: string) {
  const where: any = { userId, purpose, consumedAt: null };
  if (metaMustMatch) where.meta = metaMustMatch;
  const otp = await prisma.otpCode.findFirst({ where, orderBy: { createdAt: "desc" } });
  if (!otp) return { ok: false as const, reason: "OTP_NOT_FOUND" };
  if (otp.expiresAt < new Date()) return { ok: false as const, reason: "OTP_EXPIRED" };
  if (otp.attempts >= 5) return { ok: false as const, reason: "OTP_LOCKED" };
  const match = await bcrypt.compare(code, otp.codeHash);
  if (!match) {
    await prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return { ok: false as const, reason: "OTP_INVALID" };
  }
  await prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
  return { ok: true as const, otpId: otp.id };
}