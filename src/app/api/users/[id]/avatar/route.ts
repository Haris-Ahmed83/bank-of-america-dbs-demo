import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import {
  avatarContentType,
  avatarUrlFor,
  deleteAvatarFile,
  readAvatarFile,
  storeAvatar,
  validateAvatar,
} from "@/lib/avatar";

type Ctx = { params: Promise<{ id: string }> };

async function canManage(actorId: string, actorRole: string, targetId: string) {
  return actorId === targetId || actorRole === "ADMIN";
}

async function canView(actorId: string, actorRole: string, targetId: string) {
  return actorId === targetId || ["OPERATIONS", "ADMIN"].includes(actorRole);
}

export async function GET(_req: Request, { params }: Ctx) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!await canView(actor.id, actor.role, id)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const target = await prisma.user.findUnique({ where: { id }, select: { avatarPath: true } });
  if (!target?.avatarPath) return NextResponse.json({ error: "No profile photo" }, { status: 404 });
  try {
    const file = await readAvatarFile(target.avatarPath);
    return new NextResponse(file, {
      headers: {
        "Content-Type": avatarContentType(target.avatarPath),
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Photo not found on server" }, { status: 404 });
  }
}

async function upload(req: Request, { params }: Ctx) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!await canManage(actor.id, actor.role, id)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, avatarPath: true, updatedAt: true } });
  if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const form = await req.formData();
  const file = form.get("file") || form.get("avatar");
  if (!(file instanceof File)) return NextResponse.json({ error: "Photo is required" }, { status: 400 });
  const check = validateAvatar(file);
  if (!check.ok) return NextResponse.json({ error: check.reason }, { status: 400 });

  const newPath = await storeAvatar(id, file);
  const updated = await prisma.user.update({ where: { id }, data: { avatarPath: newPath } });
  if (target.avatarPath && target.avatarPath !== newPath) await deleteAvatarFile(target.avatarPath);

  await audit({ actorId: actor.id, actorRole: actor.role, action: "PROFILE_PHOTO_UPDATED", entityType: "User", entityId: id, details: { fileName: file.name } });
  return NextResponse.json({ avatarUrl: avatarUrlFor(id, updated.updatedAt) });
}

export async function POST(req: Request, ctx: Ctx) {
  return upload(req, ctx);
}

export async function PUT(req: Request, ctx: Ctx) {
  return upload(req, ctx);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!await canManage(actor.id, actor.role, id)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const target = await prisma.user.findUnique({ where: { id }, select: { avatarPath: true } });
  if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
  await prisma.user.update({ where: { id }, data: { avatarPath: null } });
  await deleteAvatarFile(target.avatarPath);
  await audit({ actorId: actor.id, actorRole: actor.role, action: "PROFILE_PHOTO_REMOVED", entityType: "User", entityId: id });
  return NextResponse.json({ ok: true });
}
