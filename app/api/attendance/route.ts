import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { calendarDateSchema } from "@/lib/validation/employee";
import { getTodayInQatar } from "@/lib/dates/qatar";
import { getDailyAttendanceSheet } from "@/services/attendance.service";
import { ServiceError } from "@/services/employee.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const rawDate = searchParams.get("date") || getTodayInQatar();
    const parsedDate = calendarDateSchema.safeParse(rawDate);
    if (!parsedDate.success) {
      return NextResponse.json(
        { error: "Invalid date parameter. Use YYYY-MM-DD." },
        { status: 400 }
      );
    }

    const sheet = await getDailyAttendanceSheet(parsedDate.data, {
      search: searchParams.get("search") ?? undefined,
      department: searchParams.get("department") ?? undefined,
      status: searchParams.get("status") ?? undefined,
    });

    return NextResponse.json(sheet);
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("GET /api/attendance error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to load attendance" }, { status: 500 });
  }
}

