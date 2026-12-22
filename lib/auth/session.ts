import crypto from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import type { UserRole } from "@/generated/prisma/client";

export const SESSION_COOKIE_NAME = "payroll_session";
const SESSION_TTL_HOURS = 12;

export interface AuthenticatedUser {
  id: string;
  username: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  sessionId: string;
  expiresAt: Date;
}

function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function isSecureCookieContext(): boolean {
  if (process.env.NODE_ENV !== "production") return false;
  const appUrl = process.env.APP_URL ?? "";
  if (appUrl.startsWith("http://localhost") || appUrl.startsWith("http://127.0.0.1")) {
    return false;
  }
  return true;
}

export async function createSession(params: {
  userId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000);

  await prisma.$transaction([
    prisma.session.deleteMany({
      where: {
        expiresAt: { lt: new Date() },
      },
    }),
    prisma.session.create({
      data: {
        tokenHash,
        userId: params.userId,
        expiresAt,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ? params.userAgent.slice(0, 500) : null,
      },
    }),
    prisma.user.update({
      where: { id: params.userId },
      data: { lastLoginAt: new Date() },
    }),
  ]);

  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookieContext(),
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookieContext(),
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionFromToken(
  rawToken: string | undefined
): Promise<AuthenticatedUser | null> {
  if (!rawToken || rawToken.length < 16) {
    return null;
  }

  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
        },
      },
    },
  });

  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  if (!session.user.isActive) {
    return null;
  }

  return {
    id: session.user.id,
    username: session.user.username,
    email: session.user.email,
    fullName: session.user.fullName,
    role: session.user.role,
    sessionId: session.id,
    expiresAt: session.expiresAt,
  };
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getSessionFromToken(token);
}

export async function revokeCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const tokenHash = hashToken(token);
    await prisma.session.deleteMany({ where: { tokenHash } });
  }
  await clearSessionCookie();
}

