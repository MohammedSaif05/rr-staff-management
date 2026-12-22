import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { getPayrollPeriodView } from "@/services/payroll-period.service";
import { generateBulkPayslipsZipBuffer } from "@/services/pdf-generator.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminApi();
    const { id } = await context.params;
    const meta = await prisma.payrollPeriod.findUnique({
      where: { id },
      select: { year: true, month: true },
    });
    if (!meta) {
      return NextResponse.json({ error: "Payroll period not found" }, { status: 404 });
    }

    const [period, settings] = await Promise.all([
      getPayrollPeriodView(meta.year, meta.month),
      prisma.companySettings.findUnique({
        where: { id: "default" },
        select: { companyName: true },
      }),
    ]);

    if (period.items.length === 0) {
      return NextResponse.json(
        { error: "No payroll items available to export" },
        { status: 400 }
      );
    }

    const zip = await generateBulkPayslipsZipBuffer(
      settings?.companyName || "Refined Radiance",
      period
    );
    const ym = `${period.year}-${String(period.month).padStart(2, "0")}`;

    return new NextResponse(new Uint8Array(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="payslips-${ym}.zip"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET payslips ZIP error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to generate payslips ZIP" }, { status: 500 });
  }
}

