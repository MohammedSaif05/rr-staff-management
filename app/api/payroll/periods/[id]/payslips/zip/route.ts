import { NextResponse } from "next/server";
import JSZip from "jszip";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { prisma } from "@/lib/db/prisma";
import { buildEmployeePayslipPdf } from "@/services/export-v2.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminApi();
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const supplierId = searchParams.get("supplierId") || undefined;

    const period = await prisma.payrollPeriod.findUnique({
      where: { id },
      include: {
        items: {
          where: supplierId ? { supplierId } : undefined,
          select: { employeeId: true },
        },
      },
    });
    if (!period || period.items.length === 0) {
      return NextResponse.json({ error: "No payslips available for this period." }, { status: 404 });
    }

    const zip = new JSZip();
    for (const it of period.items) {
      const { fileName, buffer } = await buildEmployeePayslipPdf(id, it.employeeId);
      zip.file(fileName, buffer);
    }
    const zipBuf = await zip.generateAsync({ type: "nodebuffer" });
    return new NextResponse(new Uint8Array(zipBuf), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="Payslips_${period.year}_${String(period.month).padStart(2, "0")}.zip"`,
      },
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not build payslip archive." }, { status: 500 })
    );
  }
}
