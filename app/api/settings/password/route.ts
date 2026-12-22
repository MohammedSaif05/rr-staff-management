import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { changePasswordSchema } from "@/lib/validation/attendance";
import { writeAuditLog } from "@/lib/audit/audit-log";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const admin = await requireAdminApi();
    const body = await request.json().catch(() => null);
    const parsed = changePasswordSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid password details" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: admin.id },
      select: { id: true, passwordHash: true },
    });
    if (!user) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    const valid = await verifyPassword(user.passwordHash, parsed.data.currentPassword);
    if (!valid) {
      return NextResponse.json(
        { error: "Current password is incorrect" },
        { status: 400 }
      );
    }

    const newHash = await hashPassword(parsed.data.newPassword);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: admin.id },
        data: { passwordHash: newHash },
      }),
      // Revoke all other active sessions for safety
      prisma.session.deleteMany({
        where: {
          userId: admin.id,
          id: { not: admin.sessionId },
        },
      }),
    ]);

    await writeAuditLog({
      actorUserId: admin.id,
      action: "ADMIN_PASSWORD_CHANGED",
      entityType: "User",
      entityId: admin.id,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("POST /api/settings/password error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to change password" }, { status: 500 });
  }
}

