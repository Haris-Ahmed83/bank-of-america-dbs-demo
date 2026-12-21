import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import { avatarUrlFor } from "./avatar";

const secret = new TextEncoder().encode(process.env.AUTH_SECRET || "dev-secret");
const COOKIE = "dbs_session";

export type SessionUser = { id: string; email: string; fullName: string; role: string; avatarUrl?: string | null };

export async function createSession(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(secret);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE, "", { path: "/", maxAge: 0 });
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    const userId = payload.sub as string;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, fullName: true, role: true, status: true, avatarPath: true, updatedAt: true },
    });
    if (!user || user.status !== "ACTIVE") return null;
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      avatarUrl: user.avatarPath ? avatarUrlFor(user.id, user.updatedAt) : null,
    };
  } catch {
    return null;
  }
}

export function requireRole(user: SessionUser | null, roles: string[]) {
  if (!user) return { ok: false as const, status: 401, error: "Unauthorized" };
  if (!roles.includes(user.role)) return { ok: false as const, status: 403, error: "Forbidden" };
  return { ok: true as const };
}

// Message returned when an administrator has blocked a user account (status LOCKED).
export function accountBlockedMessage(frozenReason?: string | null) {
  const reason = frozenReason ? ` Reason: ${frozenReason}.` : "";
  return `Your account has been blocked by an administrator.${reason} Sign-in, active sessions and banking services are disabled until your access is restored. Please contact support.`;
}
