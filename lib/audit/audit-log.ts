import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/generated/prisma/client";

const REDACTED_KEYS = new Set([
  "password",
  "passwordhash",
  "password_hash",
  "token",
  "tokenhash",
  "token_hash",
  "secret",
  "auth_secret",
  "database_url",
  "direct_url",
  "cookie",
  "authorization",
]);

function sanitizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(sanitizeValue);
  if (typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(k.toLowerCase())) {
        output[k] = "[REDACTED]";
      } else {
        output[k] = sanitizeValue(v);
      }
    }
    return output;
  }
  return value;
}

export async function writeAuditLog(params: {
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeData?: unknown;
  afterData?: unknown;
  reason?: string;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorUserId: params.actorUserId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      beforeData:
        params.beforeData !== undefined
          ? (sanitizeValue(params.beforeData) as Prisma.InputJsonValue)
          : undefined,
      afterData:
        params.afterData !== undefined
          ? (sanitizeValue(params.afterData) as Prisma.InputJsonValue)
          : undefined,
      reason: params.reason ?? null,
    },
  });
}

