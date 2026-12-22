import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { bulkApproveOvertimeSchema } from "@/lib/validation/overtime";
import { bulkDecideOvertime } from "@/services/overtime.service";
import { ServiceError } from "@/services/employee.service";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const admin = await requireAdminApi();
    const body = await request.json().catch(() => null);
    const parsed = bulkApproveOvertimeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid bulk action request" },
        { status: 400 }
      );
    }

    const result = await bulkDecideOvertime(
      parsed.data.ids,
      parsed.data.action,
      parsed.data.reason,
      admin.id
    );
    return NextResponse.json(result);
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/overtime/bulk error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to process bulk overtime action" }, { status: 500 });
  }
}

