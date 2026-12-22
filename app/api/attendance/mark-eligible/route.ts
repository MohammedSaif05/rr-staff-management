import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { markAllEligibleSchema } from "@/lib/validation/attendance";
import { markAllEligibleAttendance } from "@/services/attendance.service";
import { ServiceError } from "@/services/employee.service";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const admin = await requireAdminApi();
    const body = await request.json().catch(() => null);
    const parsed = markAllEligibleSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid bulk mark request" },
        { status: 400 }
      );
    }

    const result = await markAllEligibleAttendance(parsed.data, admin.id);
    return NextResponse.json(result);
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/attendance/mark-eligible error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json(
      { error: "Unable to run bulk attendance action" },
      { status: 500 }
    );
  }
}

