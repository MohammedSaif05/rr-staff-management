import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { getTodayInQatar } from "@/lib/dates/qatar";
import { exportOvertimeReport } from "@/services/report.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const [yDef, mDef] = getTodayInQatar().split("-").map(Number);
    const year = Number(searchParams.get("year") ?? yDef);
    const month = Number(searchParams.get("month") ?? mDef);
    const format = searchParams.get("format") === "csv" ? "csv" : "xlsx";
    const ym = `${year}-${String(month).padStart(2, "0")}`;

    const buf = await exportOvertimeReport(year, month, format);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          format === "csv"
            ? "text/csv; charset=utf-8"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="overtime-report-${ym}.${format}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET /api/reports/overtime error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to export overtime report" }, { status: 500 });
  }
}

