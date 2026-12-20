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
  const spacedCode = code.split("").join("&nbsp;&nbsp;");
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Verify your email address</title>
  </head>
  <body style="margin:0;padding:0;background:#eef2f7;font-family:Arial,Helvetica,sans-serif;color:#1f2937;-webkit-text-size-adjust:100%;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">Your Bank of America verification code is ${code}. It expires in ${EXPIRY_MINUTES} minutes.</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eef2f7;padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #dbe2ea;border-radius:10px;overflow:hidden;">

            <!-- Bank header -->
            <tr>
              <td style="background:#012169;padding:20px 32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td align="left" style="font-size:21px;font-weight:bold;color:#ffffff;letter-spacing:0.2px;font-family:Arial,Helvetica,sans-serif;">Bank&nbsp;of&nbsp;America</td>
                    <td align="right" style="font-size:10px;font-weight:bold;color:#b9c6e4;letter-spacing:1.6px;text-transform:uppercase;white-space:nowrap;">Online Banking</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr><td style="height:4px;background:#E31837;font-size:0;line-height:0;">&nbsp;</td></tr>

            <!-- Body -->
            <tr>
              <td style="padding:34px 32px 6px;">
                <div style="font-size:11px;font-weight:bold;letter-spacing:1.8px;text-transform:uppercase;color:#0047AB;margin-bottom:10px;">Account security</div>
                <h1 style="margin:0 0 14px;font-size:25px;line-height:32px;color:#012169;font-weight:bold;">Verify your email address</h1>
                <p style="margin:0 0 8px;font-size:15px;line-height:24px;color:#374151;">Hi ${name},</p>
                <p style="margin:0;font-size:15px;line-height:24px;color:#374151;">
                  Thanks for choosing Bank of America Online Banking. Enter the verification code below to confirm this email address and activate your account.
                </p>
              </td>
            </tr>

            <!-- Code box -->
            <tr>
              <td style="padding:26px 32px 8px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f5f8fc;border:1px solid #d7e0ee;border-left:5px solid #012169;border-radius:6px;">
                  <tr>
                    <td align="center" style="padding:24px 18px 22px;">
                      <div style="font-size:11px;font-weight:bold;letter-spacing:1.8px;text-transform:uppercase;color:#5b6b82;margin-bottom:12px;">Your verification code</div>
                      <div style="font-size:36px;line-height:44px;font-weight:bold;color:#012169;letter-spacing:2px;font-family:'Courier New',Courier,monospace;">${spacedCode}</div>
                      <div style="font-size:12px;line-height:18px;color:#64748b;margin-top:12px;">This code expires in ${EXPIRY_MINUTES} minutes and can be used only once.</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Security notice -->
            <tr>
              <td style="padding:20px 32px 0;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#fbfcfe;border:1px solid #e5eaf2;border-radius:6px;">
                  <tr>
                    <td style="padding:16px 18px;">
                      <div style="font-size:13px;font-weight:bold;color:#012169;margin-bottom:8px;">Keep your account secure</div>
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr><td style="font-size:12.5px;line-height:19px;color:#4b5563;padding:2px 0;">&bull;&nbsp; Never share this code with anyone, including anyone who contacts you.</td></tr>
                        <tr><td style="font-size:12.5px;line-height:19px;color:#4b5563;padding:2px 0;">&bull;&nbsp; Bank of America will never ask you for this code by phone, text or email.</td></tr>
                        <tr><td style="font-size:12.5px;line-height:19px;color:#4b5563;padding:2px 0;">&bull;&nbsp; If you did not request this code, you can safely ignore this email.</td></tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td style="padding:24px 32px 30px;">
                <p style="margin:0;font-size:13px;line-height:21px;color:#6b7280;">
                  Need help? Reply to this email or contact Online Banking support. Please do not forward this message.
                </p>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background:#f5f7fa;border-top:1px solid #e5eaf2;padding:20px 32px;">
                <p style="margin:0 0 6px;font-size:11px;line-height:17px;color:#8a94a3;">
                  Bank of America Online Banking &bull; Account security notification
                </p>
                <p style="margin:0;font-size:10.5px;line-height:16px;color:#9aa4b2;">
                  This message was sent to the email address on file for your account. University project simulation &mdash; not affiliated with Bank of America Corporation.
                </p>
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
    subject: "Your Bank of America verification code",
    html: verificationEmailHtml(user.fullName, code),
    text: `Your Bank of America verification code is ${code}. It expires in ${EXPIRY_MINUTES} minutes. If you did not request this code, you can safely ignore this email.`,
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
