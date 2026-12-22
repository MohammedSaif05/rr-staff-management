import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { getPayrollPeriodView } from "@/services/payroll-period.service";
import { generatePayslipPdfBuffer } from "@/services/pdf-generator.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; employeeId: string }> }
) {
  try {
    await requireAdminApi();
    const { id, employeeId } = await context.params;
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

    const item = period.items.find((i) => i.employeeId === employeeId);
    if (!item) {
      return NextResponse.json(
        { error: "Employee payslip not found in this payroll period" },
        { status: 404 }
      );
    }

    const pdf = await generatePayslipPdfBuffer(
      settings?.companyName || "Refined Radiance",
      period.year,
      period.month,
      item,
      period.status
    );
    const safeCode = item.employeeCode.replace(/[^A-Za-z0-9._-]/g, "_");
    const ym = `${period.year}-${String(period.month).padStart(2, "0")}`;

    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="payslip-${safeCode}-${ym}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET payslip PDF error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to generate payslip PDF" }, { status: 500 });
  }
}

