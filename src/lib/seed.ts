import { prisma } from "./prisma";
import bcrypt from "bcryptjs";

export async function seedDemoData() {
  const ensureUser = async (data: { fullName: string; email: string; phone?: string; cnic?: string; dob?: Date; address?: string; password: string; role: string }) => {
    const exists = await prisma.user.findUnique({ where: { email: data.email } });
    if (exists) {
      // Demo accounts are pre-verified so existing credentials keep working.
      if (!exists.emailVerifiedAt) {
        return prisma.user.update({ where: { id: exists.id }, data: { emailVerifiedAt: new Date() } });
      }
      return exists;
    }
    const passwordHash = await bcrypt.hash(data.password, 10);
    const { password, ...rest } = data;
    return prisma.user.create({ data: { ...rest, passwordHash, emailVerifiedAt: new Date() } as any });
  };

  const admin = await ensureUser({ fullName: "System Admin", email: "admin@dbs.pk", phone: "03000000001", password: "Admin@123", role: "ADMIN" });
  const ops = await ensureUser({ fullName: "Operations Officer", email: "ops@dbs.pk", phone: "03000000002", password: "Ops@12345", role: "OPERATIONS" });
  const ali = await ensureUser({ fullName: "Ali Khan", email: "ali@dbs.pk", phone: "03001234567", cnic: "3520112345671", dob: new Date("2000-01-15"), address: "House 12, Gulberg, Lahore", password: "Ali@12345", role: "CUSTOMER" });
  const sara = await ensureUser({ fullName: "Sara Ahmed", email: "sara@dbs.pk", phone: "03007654321", cnic: "3520298765432", dob: new Date("1999-05-20"), address: "Flat 4, DHA, Karachi", password: "Sara@12345", role: "CUSTOMER" });

  const acct1 = await prisma.cbsAccount.findUnique({ where: { accountNumber: "PKDBS1000000001" } });
  const aliAcct = acct1 || await prisma.cbsAccount.create({ data: { accountNumber: "PKDBS1000000001", customerId: "CBS-CUST-1001", userId: ali.id, accountType: "SAVINGS", currency: "PKR", balance: 15000000, availableBalance: 15000000, status: "ACTIVE" } });
  if (!aliAcct.userId) await prisma.cbsAccount.update({ where: { id: aliAcct.id }, data: { userId: ali.id } });

  const acct2 = await prisma.cbsAccount.findUnique({ where: { accountNumber: "PKDBS2000000001" } });
  const saraAcct = acct2 || await prisma.cbsAccount.create({ data: { accountNumber: "PKDBS2000000001", customerId: "CBS-CUST-2001", userId: sara.id, accountType: "CURRENT", currency: "PKR", balance: 25000000, availableBalance: 25000000, status: "ACTIVE" } });
  if (!saraAcct.userId) await prisma.cbsAccount.update({ where: { id: saraAcct.id }, data: { userId: sara.id } });

  const app1 = await prisma.accountApplication.findUnique({ where: { applicationNo: "APP-2026-0001" } });
  if (!app1) await prisma.accountApplication.create({ data: { applicationNo: "APP-2026-0001", userId: ali.id, accountType: "SAVINGS", fullName: ali.fullName, cnic: ali.cnic!, dob: ali.dob!, phone: ali.phone!, email: ali.email, address: ali.address!, status: "ACTIVE", kycStatus: "VERIFIED", kycReference: "KYC-SEED-ALI", kycCheckedAt: new Date(), cbsCustomerId: aliAcct.customerId, cbsAccountId: aliAcct.id, accountNumber: aliAcct.accountNumber, submittedAt: new Date(), decidedAt: new Date(), activatedAt: new Date() } });
  const app2 = await prisma.accountApplication.findUnique({ where: { applicationNo: "APP-2026-0002" } });
  if (!app2) await prisma.accountApplication.create({ data: { applicationNo: "APP-2026-0002", userId: sara.id, accountType: "CURRENT", fullName: sara.fullName, cnic: sara.cnic!, dob: sara.dob!, phone: sara.phone!, email: sara.email, address: sara.address!, status: "ACTIVE", kycStatus: "VERIFIED", kycReference: "KYC-SEED-SARA", kycCheckedAt: new Date(), cbsCustomerId: saraAcct.customerId, cbsAccountId: saraAcct.id, accountNumber: saraAcct.accountNumber, submittedAt: new Date(), decidedAt: new Date(), activatedAt: new Date() } });

  // Normalize older approved applications (status ACCOUNT_CREATED) whose mock CBS account is already active.
  const legacyApproved = await prisma.accountApplication.findMany({
    where: { status: { in: ["ACCOUNT_CREATED", "APPROVED"] }, accountNumber: { not: null }, cbsAccountId: { not: null } },
    select: { id: true, status: true, cbsAccountId: true, decidedAt: true, activatedAt: true },
  });
  for (const legacy of legacyApproved) {
    const acct = await prisma.cbsAccount.findUnique({ where: { id: legacy.cbsAccountId! } });
    if (acct && acct.status === "ACTIVE") {
      const now = new Date();
      await prisma.$transaction([
        prisma.accountApplication.update({
          where: { id: legacy.id },
          data: { status: "ACTIVE", cbsCustomerId: acct.customerId, decidedAt: legacy.decidedAt ?? now, activatedAt: legacy.activatedAt ?? now },
        }),
        prisma.applicationStatusHistory.create({
          data: {
            applicationId: legacy.id,
            fromStatus: legacy.status,
            toStatus: "ACTIVE",
            note: `Existing active mock CBS account ${acct.accountNumber} confirmed active.`,
          },
        }),
      ]);
    }
  }

  const b1 = await prisma.beneficiary.findFirst({ where: { userId: ali.id, accountNumber: saraAcct.accountNumber } });
  if (!b1) await prisma.beneficiary.create({ data: { userId: ali.id, nickname: "Sara Ahmed", accountNumber: saraAcct.accountNumber, accountTitle: "Sara Ahmed", bankName: "DBS Bank (Same Bank)", cbsAccountId: saraAcct.id, status: "ACTIVE" } });
  const b2 = await prisma.beneficiary.findFirst({ where: { userId: sara.id, accountNumber: aliAcct.accountNumber } });
  if (!b2) await prisma.beneficiary.create({ data: { userId: sara.id, nickname: "Ali Khan", accountNumber: aliAcct.accountNumber, accountTitle: "Ali Khan", bankName: "DBS Bank (Same Bank)", cbsAccountId: aliAcct.id, status: "ACTIVE" } });

  const existingSeedLog = await prisma.auditLog.findFirst({ where: { action: "DEMO_SEEDED" } });
  if (!existingSeedLog) await prisma.auditLog.create({ data: { actorId: admin.id, actorRole: "ADMIN", action: "DEMO_SEEDED", entityType: "System", details: JSON.stringify({ ali: ali.email, sara: sara.email }) } });
  return { seeded: true };
}