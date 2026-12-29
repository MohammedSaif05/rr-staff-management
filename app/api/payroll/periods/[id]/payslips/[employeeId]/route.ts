import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { buildEmployeePayslipPdf } from "@/services/export-v2.service";
import { ServiceError } from "@/services/supplier.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; employeeId: string }> }
) {
  try {
    await requireAdminApi();
    const { id, employeeId } = await context.params;
    const { fileName, buffer } = await buildEmployeePayslipPdf(id, employeeId);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not generate payslip." }, { status: 500 })
    );
  }
}
