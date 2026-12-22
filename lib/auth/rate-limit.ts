import { prisma } from "@/lib/db/prisma";

const WINDOW_MINUTES = 15;
const MAX_FAILURES_PER_IDENTIFIER = 5;
const MAX_FAILURES_PER_IP = 20;

export function extractClientIp(headers: Headers): string {
  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "unknown";
}

export async function checkLoginRateLimit(
  identifier: string,
  ipAddress: string
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  const windowStart = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000);
  const normalizedIdentifier = identifier.trim().toLowerCase();

  const [identifierFailures, ipFailures] = await Promise.all([
    prisma.loginAttempt.count({
      where: {
        identifier: normalizedIdentifier,
        succeeded: false,
        createdAt: { gte: windowStart },
      },
    }),
    ipAddress !== "unknown"
      ? prisma.loginAttempt.count({
          where: {
            ipAddress,
            succeeded: false,
            createdAt: { gte: windowStart },
          },
        })
      : Promise.resolve(0),
  ]);

  if (
    identifierFailures >= MAX_FAILURES_PER_IDENTIFIER ||
    ipFailures >= MAX_FAILURES_PER_IP
  ) {
    return {
      allowed: false,
      retryAfterSeconds: WINDOW_MINUTES * 60,
    };
  }

  return { allowed: true };
}

export async function recordLoginAttempt(params: {
  identifier: string;
  ipAddress: string;
  succeeded: boolean;
}): Promise<void> {
  await prisma.loginAttempt.create({
    data: {
      identifier: params.identifier.trim().toLowerCase(),
      ipAddress: params.ipAddress,
      succeeded: params.succeeded,
    },
  });

  // Periodically prune old attempts (> 24 hours) without blocking sign-in on failure
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  prisma.loginAttempt
    .deleteMany({ where: { createdAt: { lt: cutoff } } })
    .catch(() => {});
}

