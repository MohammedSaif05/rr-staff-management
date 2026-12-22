import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import {
  exportEmployeesCsv,
  exportEmployeesXlsx,
} from "@/services/employee-import-export.service";
import type { EmploymentStatus } from "@/generated/prisma/client";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const format = (searchParams.get("format") ?? "xlsx").toLowerCase();
    const statusParam = searchParams.get("status") ?? "ALL";
    const status = (
      ["ALL", "ACTIVE", "INACTIVE", "TERMINATED"].includes(statusParam)
        ? statusParam
        : "ALL"
    ) as "ALL" | EmploymentStatus;
    const department = searchParams.get("department") ?? undefined;
    const search = searchParams.get("search") ?? undefined;

    if (format === "csv") {
      const csv = await exportEmployeesCsv({ status, department, search });
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="employees-export.csv"',
          "Cache-Control": "no-store",
        },
      });
    }

    const buffer = await exportEmployeesXlsx({ status, department, search });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="employees-export.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET /api/employees/export error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to export employees" }, { status: 500 });
  }
}

