import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { bulkAttendanceSaveSchema } from "@/lib/validation/attendance";
import { saveBulkAttendance } from "@/services/attendance.service";
import { ServiceError } from "@/services/employee.service";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const admin = await requireAdminApi();
    const body = await request.json().catch(() => null);
    const parsed = bulkAttendanceSaveSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Invalid attendance changes",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const result = await saveBulkAttendance(parsed.data, admin.id);
    return NextResponse.json(result);
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/attendance/bulk error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json(
      { error: "Unable to save attendance changes" },
      { status: 500 }
    );
  }
}

