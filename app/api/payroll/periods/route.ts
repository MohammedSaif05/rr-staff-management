import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { getTodayInQatar } from "@/lib/dates/qatar";
import { getPayrollPeriodView } from "@/services/payroll-period.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const [yDef, mDef] = getTodayInQatar().split("-").map(Number);
    const year = Number(searchParams.get("year") ?? yDef);
    const month = Number(searchParams.get("month") ?? mDef);

    if (
      !Number.isInteger(year) ||
      year < 2000 ||
      year > 2100 ||
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12
    ) {
      return NextResponse.json({ error: "Invalid year or month" }, { status: 400 });
    }

    const period = await getPayrollPeriodView(year, month);
    return NextResponse.json({ period });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET /api/payroll/periods error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to load payroll period" }, { status: 500 });
  }
}

