import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { promises as fs } from "fs";
import path from "path";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const app = await prisma.accountApplication.findUnique({ where: { id } });
  if (!app || app.userId !== user.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!['DRAFT','INFO_REQUESTED','KYC_FAILED'].includes(app.status)) return NextResponse.json({ error: "Application cannot be edited in current status." }, { status: 400 });

  const form = await req.formData();
  const docType = String(form.get('docType') || '');
  const file = form.get('file');
  if (!['CNIC_FRONT','CNIC_BACK'].includes(docType)) return NextResponse.json({ error: "Invalid document type" }, { status: 400 });
  if (!(file instanceof File)) return NextResponse.json({ error: "File is required" }, { status: 400 });
  if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "Max file size is 5MB" }, { status: 400 });

  const bytes = Buffer.from(await file.arrayBuffer());
  const uploadDir = path.join(process.cwd(), '.data', 'uploads', id);
  await fs.mkdir(uploadDir, { recursive: true });
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const stored = `${docType}_${Date.now()}_${safeName}`;
  const fullPath = path.join(uploadDir, stored);
  await fs.writeFile(fullPath, bytes);

  await prisma.applicationDocument.deleteMany({ where: { applicationId: id, docType } });
  const doc = await prisma.applicationDocument.create({ data: { applicationId: id, docType, fileName: file.name, filePath: fullPath, mimeType: file.type || 'application/octet-stream' } });
  await audit({ actorId: user.id, actorRole: user.role, action: 'DOCUMENT_UPLOADED', entityType: 'AccountApplication', entityId: id, details: { docType, fileName: file.name } });
  return NextResponse.json({ document: { id: doc.id, docType: doc.docType, fileName: doc.fileName } });
}
