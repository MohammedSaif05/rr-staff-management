import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { buildEmployeeTemplateXlsx } from "@/services/employee-excel.service";

export async function GET() {
  try {
    await requireAdminApi();
    const buffer = await buildEmployeeTemplateXlsx();
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="Refined_Radiance_Employee_Template.xlsx"',
      },
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not generate template." }, { status: 500 })
    );
  }
}
