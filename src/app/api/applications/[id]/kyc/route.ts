import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const app = await prisma.accountApplication.findUnique({ where: { id }, include: { documents: true } });
  if (!app) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (user.role === "CUSTOMER" && app.userId !== user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!["SUBMITTED", "KYC_FAILED", "KYC_PENDING"].includes(app.status)) return NextResponse.json({ error: "KYC can only run after submission." }, { status: 400 });
  const hasDocs = app.documents.some((d) => d.docType === "CNIC_FRONT") && app.documents.some((d) => d.docType === "CNIC_BACK");
  const cnicDigits = app.cnic.replace(/[^0-9]/g, "");
  const pass = hasDocs && cnicDigits.length === 13 && app.fullName.trim().length >= 3;

  await prisma.applicationStatusHistory.create({ data: { applicationId: id, fromStatus: app.status, toStatus: "KYC_PENDING", note: "KYC verification started (mock service)", actorId: user.id } });
  const kycStatus = pass ? "VERIFIED" : "FAILED";
  const newStatus = pass ? "UNDER_REVIEW" : "KYC_FAILED";
  const kycReference = `KYC-${Date.now().toString().slice(-8)}`;
  const updated = await prisma.accountApplication.update({
    where: { id },
    data: {
      kycStatus,
      kycReference,
      kycCheckedAt: new Date(),
      status: newStatus,
      remarks: pass ? "Identity verification passed (mock). Pending operations review." : "Identity verification failed (mock). Please check CNIC/documents and resubmit.",
    },
  });
  await prisma.applicationStatusHistory.create({ data: { applicationId: id, fromStatus: "KYC_PENDING", toStatus: newStatus, note: pass ? `KYC verified (${kycReference})` : `KYC failed (${kycReference})`, actorId: user.id } });
  await audit({ actorId: user.id, actorRole: user.role, action: "KYC_COMPLETED", entityType: "AccountApplication", entityId: id, details: { kycStatus, kycReference } });
  await notify(app.userId, "KYC", pass ? "Identity verification passed" : "Identity verification failed", pass ? `Your identity verification passed for ${app.applicationNo}. Your application is now under review.` : `Identity verification failed for ${app.applicationNo}. Please review your details and resubmit.`);
  return NextResponse.json({ application: updated, kyc: { status: kycStatus, reference: kycReference } });
}