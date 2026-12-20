import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { promises as fs } from "fs";
import path from "path";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; docId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, docId } = await params;
  const app = await prisma.accountApplication.findUnique({ where: { id }, include: { documents: true } });
  if (!app) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const isOwner = app.userId === user.id;
  const isStaff = ["OPERATIONS", "ADMIN"].includes(user.role);
  if (!isOwner && !isStaff) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const doc = app.documents.find((d) => d.id === docId);
  if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });

  const fullPath = path.resolve(doc.filePath);
  const allowedBase = path.resolve(path.join(process.cwd(), ".data", "uploads"));
  if (!fullPath.startsWith(allowedBase)) return NextResponse.json({ error: "Invalid file" }, { status: 400 });

  try {
    const file = await fs.readFile(fullPath);
    return new NextResponse(file, {
      headers: {
        "Content-Type": doc.mimeType || "application/octet-stream",
        "Content-Disposition": `inline; filename="${doc.fileName.replace(/"/g, "")}"`,
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found on server" }, { status: 404 });
  }
}