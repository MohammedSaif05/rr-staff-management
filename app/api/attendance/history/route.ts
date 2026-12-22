import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { attendanceHistoryQuerySchema } from "@/lib/validation/attendance";
import { getAttendanceAuditHistory } from "@/services/attendance.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const parsed = attendanceHistoryQuerySchema.safeParse({
      employeeId: searchParams.get("employeeId") ?? undefined,
      date: searchParams.get("date") ?? undefined,
      fromDate: searchParams.get("fromDate") ?? undefined,
      toDate: searchParams.get("toDate") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid history filter" },
        { status: 400 }
      );
    }

    const logs = await getAttendanceAuditHistory(parsed.data);
    return NextResponse.json({ logs });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET /api/attendance/history error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json(
      { error: "Unable to load attendance history" },
      { status: 500 }
    );
  }
}

