import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import {
  buildEtasReconciliationXlsx,
  buildPayrollSummaryPdf,
  buildPayrollWorkbookXlsx,
} from "@/services/export-v2.service";
import { ServiceError } from "@/services/supplier.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const now = new Date();
    const year = Number(searchParams.get("year") ?? now.getUTCFullYear());
    const month = Number(searchParams.get("month") ?? now.getUTCMonth() + 1);
    const supplierId = searchParams.get("supplierId") || undefined;
    const format = searchParams.get("format") ?? "xlsx";
    const stamp = `${year}_${String(month).padStart(2, "0")}`;

    if (format === "pdf") {
      const buf = await buildPayrollSummaryPdf(year, month, supplierId);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="Refined_Radiance_Payroll_${stamp}.pdf"`,
        },
      });
    }
    if (format === "etas-xlsx") {
      const buf = await buildEtasReconciliationXlsx(year, month, supplierId);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="Refined_Radiance_ETAS_Reconciliation_${stamp}.xlsx"`,
        },
      });
    }

    const buf = await buildPayrollWorkbookXlsx(year, month, supplierId);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Refined_Radiance_Payroll_${stamp}.xlsx"`,
      },
    });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not export report." }, { status: 500 })
    );
  }
}
