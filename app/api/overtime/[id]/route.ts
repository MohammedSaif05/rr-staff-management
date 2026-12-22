import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { updateOvertimeSchema } from "@/lib/validation/overtime";
import {
  deleteOvertimeEntry,
  updateOvertimeEntry,
} from "@/services/overtime.service";
import { ServiceError } from "@/services/employee.service";

export async function PATCH(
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
    const parsed = updateOvertimeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid overtime update" },
        { status: 400 }
      );
    }

    const entry = await updateOvertimeEntry(id, parsed.data, admin.id);
    return NextResponse.json({ entry });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("PATCH /api/overtime/[id] error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to update overtime" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const admin = await requireAdminApi();
    const { id } = await context.params;
    await deleteOvertimeEntry(id, admin.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("DELETE /api/overtime/[id] error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to delete overtime" }, { status: 500 });
  }
}

