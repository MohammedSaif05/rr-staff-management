import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { exportEmployeesXlsx } from "@/services/employee-excel.service";
import type { EmploymentStatus } from "@/generated/prisma/client";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const s = searchParams.get("status");
    const status =
      s === "ACTIVE" || s === "INACTIVE" || s === "TERMINATED"
        ? (s as EmploymentStatus)
        : "ALL";
    const buffer = await exportEmployeesXlsx({
      supplierId: searchParams.get("supplierId") || undefined,
      status,
    });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="Refined_Radiance_Employees.xlsx"',
      },
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not export employees." }, { status: 500 })
    );
  }
}
