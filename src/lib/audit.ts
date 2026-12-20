import { prisma } from "./prisma";

export async function audit(opts: {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: unknown;
  ipAddress?: string | null;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: opts.actorId ?? null,
        actorRole: opts.actorRole ?? null,
        action: opts.action,
        entityType: opts.entityType,
        entityId: opts.entityId ?? null,
        details: opts.details ? JSON.stringify(opts.details) : null,
        ipAddress: opts.ipAddress ?? null,
      },
    });
  } catch (e) {
    console.error("audit log failed", e);
  }
}
