import { prisma } from "./prisma";
import { createOtp } from "./otp";
import { isDemoEmailMode, sendEmail } from "./email";

const COOLDOWN_MS = 60 * 1000;
const MAX_PER_HOUR = 5;
const EXPIRY_MINUTES = 5;

export type IssueEmailOtpResult =
  | { ok: true; sent: boolean; demoOtp?: string; expiresAt: Date; expiresInSeconds: number }
  | { ok: false; code: "COOLDOWN" | "RATE_LIMITED" | "SEND_FAILED"; message: string; retryAfter?: number };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] || ch));
}

export function verificationEmailHtml(fullName: string, code: string) {
  const name = escapeHtml(fullName || "Customer");
  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
            <tr><td style="height:6px;background:linear-gradient(90deg,#012169,#0047AB,#E31837);"></td></tr>
            <tr>
              <td style="padding:28px 28px 8px;">
                <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#64748b;font-weight:bold;">Bank of America · Demo</div>
                <h1 style="margin:12px 0 8px;font-size:22px;color:#012169;">Verify your email address</h1>
                <p style="margin:0;font-size:14px;line-height:22px;color:#475569;">Hi ${name}, use the code below to finish setting up your digital banking profile.</p>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 28px;">
                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:18px;text-align:center;">
                  <div style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#64748b;font-weight:bold;margin-bottom:8px;">Your verification code</div>
                  <div style="font-size:34px;letter-spacing:10px;font-weight:bold;color:#012169;font-family:'Courier New',monospace;">${code}</div>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:0 28px 26px;">
                <p style="margin:0;font-size:13px;line-height:20px;color:#64748b;">This code expires in ${EXPIRY_MINUTES} minutes. If you did not request it, you can safely ignore this email.</p>
                <p style="margin:18px 0 0;font-size:12px;line-height:18px;color:#94a3b8;">This is a university project simulation. Never share this code with anyone.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function issueEmailOtp(user: { id: string; email: string; fullName: string }): Promise<IssueEmailOtpResult> {
  const latest = await prisma.otpCode.findFirst({
    where: { userId: user.id, purpose: "EMAIL_VERIFY" },
    orderBy: { createdAt: "desc" },
  });

  if (latest) {
    const elapsed = Date.now() - latest.createdAt.getTime();
    if (elapsed < COOLDOWN_MS) {
      const retryAfter = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
      return { ok: false, code: "COOLDOWN", message: `Please wait ${retryAfter} seconds before requesting another code.`, retryAfter };
    }
  }

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentCount = await prisma.otpCode.count({
    where: { userId: user.id, purpose: "EMAIL_VERIFY", createdAt: { gte: hourAgo } },
  });
  if (recentCount >= MAX_PER_HOUR) {
    return { ok: false, code: "RATE_LIMITED", message: "Too many verification codes requested. Please try again in an hour." };
  }

  // Only the newest code should stay valid.
  await prisma.otpCode.updateMany({
    where: { userId: user.id, purpose: "EMAIL_VERIFY", consumedAt: null },
    data: { consumedAt: new Date() },
  });

  const { code, expiresAt } = await createOtp(user.id, "EMAIL_VERIFY");
  const expiresInSeconds = Math.round((expiresAt.getTime() - Date.now()) / 1000);

  if (isDemoEmailMode()) {
    console.log(`[EMAIL DEMO] Verification code for ${user.email}: ${code}`);
    return { ok: true, sent: false, demoOtp: code, expiresAt, expiresInSeconds };
  }

  const result = await sendEmail({
    to: user.email,
    subject: "Your DBS email verification code",
    html: verificationEmailHtml(user.fullName, code),
    text: `Your DBS email verification code is ${code}. It expires in ${EXPIRY_MINUTES} minutes.`,
  });

  if (!result.ok) {
    // Free the cooldown so the customer can retry immediately after a provider error.
    await prisma.otpCode.updateMany({
      where: { userId: user.id, purpose: "EMAIL_VERIFY", consumedAt: null },
      data: { consumedAt: new Date() },
    });
    return { ok: false, code: "SEND_FAILED", message: result.error };
  }

  return { ok: true, sent: true, expiresAt, expiresInSeconds };
}
