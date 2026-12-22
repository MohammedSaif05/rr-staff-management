import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { getTodayInQatar } from "@/lib/dates/qatar";
import { calendarDateSchema } from "@/lib/validation/employee";
import {
  exportDailyAttendanceReport,
  exportIndividualAttendanceReport,
  exportMonthlyAttendanceReport,
} from "@/services/report.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get("type") ?? "summary").toLowerCase();
    const format = searchParams.get("format") === "csv" ? "csv" : "xlsx";
    const [yDef, mDef] = getTodayInQatar().split("-").map(Number);
    const year = Number(searchParams.get("year") ?? yDef);
    const month = Number(searchParams.get("month") ?? mDef);
    const ym = `${year}-${String(month).padStart(2, "0")}`;

    let buf: Buffer;
    let fileName: string;

    if (type === "daily") {
      const dateRaw = searchParams.get("date") || getTodayInQatar();
      const parsedDate = calendarDateSchema.safeParse(dateRaw);
      if (!parsedDate.success) {
        return NextResponse.json({ error: "Invalid date" }, { status: 400 });
      }
      buf = await exportDailyAttendanceReport(parsedDate.data, format);
      fileName = `attendance-daily-${parsedDate.data}.${format}`;
    } else if (type === "individual") {
      const employeeId = searchParams.get("employeeId") ?? "";
      if (!employeeId) {
        return NextResponse.json({ error: "employeeId is required" }, { status: 400 });
      }
      buf = await exportIndividualAttendanceReport(employeeId, year, month, format);
      fileName = `attendance-individual-${ym}.${format}`;
    } else if (type === "absence" || type === "unmarked" || type === "summary") {
      buf = await exportMonthlyAttendanceReport(year, month, type, format);
      fileName = `attendance-${type}-${ym}.${format}`;
    } else {
      return NextResponse.json({ error: "Unsupported report type" }, { status: 400 });
    }

    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          format === "csv"
            ? "text/csv; charset=utf-8"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET /api/reports/attendance error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to export attendance report" }, { status: 500 });
  }
}

