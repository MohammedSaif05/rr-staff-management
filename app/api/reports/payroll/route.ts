import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { getTodayInQatar } from "@/lib/dates/qatar";
import { getPayrollPeriodView } from "@/services/payroll-period.service";
import { generatePayrollSummaryPdfBuffer } from "@/services/pdf-generator.service";
import { exportPayrollReport } from "@/services/report.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const [yDef, mDef] = getTodayInQatar().split("-").map(Number);
    const year = Number(searchParams.get("year") ?? yDef);
    const month = Number(searchParams.get("month") ?? mDef);
    const format = (searchParams.get("format") ?? "xlsx").toLowerCase();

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

    const ym = `${year}-${String(month).padStart(2, "0")}`;

    if (format === "pdf") {
      const [period, settings] = await Promise.all([
        getPayrollPeriodView(year, month),
        prisma.companySettings.findUnique({
          where: { id: "default" },
          select: { companyName: true },
        }),
      ]);
      const pdf = await generatePayrollSummaryPdfBuffer(
        settings?.companyName || "Refined Radiance",
        period
      );
      return new NextResponse(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="payroll-report-${ym}.pdf"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const fmt = format === "csv" ? "csv" : "xlsx";
    const buf = await exportPayrollReport(year, month, fmt);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          fmt === "csv"
            ? "text/csv; charset=utf-8"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="payroll-report-${ym}.${fmt}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET /api/reports/payroll error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to export payroll report" }, { status: 500 });
  }
}

