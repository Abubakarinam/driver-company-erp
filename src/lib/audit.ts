import type { Prisma } from "@prisma/client";
import { db } from "./db";

export async function audit(
  tx: Prisma.TransactionClient | typeof db,
  input: {
    organizationId: string;
    userId?: string | null;
    action: string;
    entity: string;
    entityId?: string | null;
    data?: Prisma.InputJsonValue;
  },
) {
  await tx.auditLog.create({
    data: {
      organizationId: input.organizationId,
      userId: input.userId ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      data: input.data,
    },
  });
}
