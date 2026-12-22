import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { approveOvertimeSchema } from "@/lib/validation/overtime";
import { decideOvertimeEntry } from "@/services/overtime.service";
import { ServiceError } from "@/services/employee.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const admin = await requireAdminApi();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = approveOvertimeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid approval request" },
        { status: 400 }
      );
    }

    const updated = await decideOvertimeEntry(
      id,
      parsed.data.action,
      parsed.data.reason,
      admin.id
    );
    return NextResponse.json({ id: updated.id, status: updated.status });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/overtime/[id]/approve error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to update approval status" }, { status: 500 });
  }
}

