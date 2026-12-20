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
  if (!app || app.userId !== user.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!["DRAFT", "INFO_REQUESTED", "KYC_FAILED"].includes(app.status)) return NextResponse.json({ error: "Application cannot be submitted in current status." }, { status: 400 });
  const hasFront = app.documents.some((d) => d.docType === "CNIC_FRONT");
  const hasBack = app.documents.some((d) => d.docType === "CNIC_BACK");
  if (!hasFront || !hasBack) return NextResponse.json({ error: "Please upload CNIC front and back before submitting." }, { status: 400 });

  const updated = await prisma.accountApplication.update({
    where: { id },
    data: { status: "SUBMITTED", submittedAt: new Date(), remarks: null },
  });
  await prisma.applicationStatusHistory.create({ data: { applicationId: id, fromStatus: app.status, toStatus: "SUBMITTED", note: "Application submitted by customer", actorId: user.id } });
  await audit({ actorId: user.id, actorRole: user.role, action: "APPLICATION_SUBMITTED", entityType: "AccountApplication", entityId: id, details: { applicationNo: app.applicationNo } });
  await notify(user.id, "APPLICATION", "Application submitted", `Your account application ${app.applicationNo} was submitted successfully.`);
  return NextResponse.json({ application: updated });
}