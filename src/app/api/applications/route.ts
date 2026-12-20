import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { z } from "zod";

const schema = z.object({
  fullName: z.string().min(3),
  cnic: z.string().min(13),
  dob: z.string(),
  phone: z.string().min(10),
  email: z.string().email(),
  address: z.string().min(5),
  accountType: z.string().default("SAVINGS"),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const items = await prisma.accountApplication.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, include: { documents: true } });
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = schema.parse(await req.json());
    const count = await prisma.accountApplication.count();
    const applicationNo = `APP-2026-${String(count + 1).padStart(4,'0')}`;
    const app = await prisma.accountApplication.create({
      data: {
        applicationNo, userId: user.id, accountType: body.accountType || 'SAVINGS',
        fullName: body.fullName, cnic: body.cnic, dob: new Date(body.dob), phone: body.phone, email: body.email, address: body.address,
        status: 'DRAFT',
      }
    });
    await prisma.applicationStatusHistory.create({ data: { applicationId: app.id, fromStatus: null, toStatus: 'DRAFT', note: 'Application created', actorId: user.id } });
    await audit({ actorId: user.id, actorRole: user.role, action: 'APPLICATION_CREATED', entityType: 'AccountApplication', entityId: app.id, details: { applicationNo } });
    return NextResponse.json({ application: app });
  } catch (e: any) {
    if (e?.name === 'ZodError') return NextResponse.json({ error: 'Invalid input', issues: e.issues }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: 'Failed to create application' }, { status: 500 });
  }
}
