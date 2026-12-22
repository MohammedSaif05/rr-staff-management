import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { loginSchema } from "@/lib/validation/auth";
import { verifyPassword } from "@/lib/auth/password";
import { createSession, setSessionCookie } from "@/lib/auth/session";
import {
  checkLoginRateLimit,
  extractClientIp,
  recordLoginAttempt,
} from "@/lib/auth/rate-limit";
import { verifySameOrigin } from "@/lib/permissions/require-admin";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid login details" },
      { status: 400 }
    );
  }

  const { identifier, password } = parsed.data;
  const normalizedIdentifier = identifier.trim().toLowerCase();
  const ipAddress = extractClientIp(request.headers);

  try {
    const rateLimit = await checkLoginRateLimit(normalizedIdentifier, ipAddress);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: "Too many failed sign-in attempts. Please wait and try again.",
        },
        {
          status: 429,
          headers: rateLimit.retryAfterSeconds
            ? { "Retry-After": String(rateLimit.retryAfterSeconds) }
            : undefined,
        }
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: normalizedIdentifier, mode: "insensitive" } },
          { email: { equals: normalizedIdentifier, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        passwordHash: true,
      },
    });

    if (!user || !user.isActive) {
      await recordLoginAttempt({
        identifier: normalizedIdentifier,
        ipAddress,
        succeeded: false,
      });
      return NextResponse.json(
        { error: "Invalid username/email or password" },
        { status: 401 }
      );
    }

    const passwordValid = await verifyPassword(user.passwordHash, password);
    if (!passwordValid) {
      await recordLoginAttempt({
        identifier: normalizedIdentifier,
        ipAddress,
        succeeded: false,
      });
      return NextResponse.json(
        { error: "Invalid username/email or password" },
        { status: 401 }
      );
    }

    await recordLoginAttempt({
      identifier: normalizedIdentifier,
      ipAddress,
      succeeded: true,
    });

    const { token, expiresAt } = await createSession({
      userId: user.id,
      ipAddress,
      userAgent: request.headers.get("user-agent"),
    });

    await setSessionCookie(token, expiresAt);

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login error:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json(
      { error: "Unable to process sign-in right now. Check server configuration." },
      { status: 500 }
    );
  }
}

