import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import {
  buildEmployeeTemplateCsv,
  buildEmployeeTemplateXlsx,
} from "@/services/employee-import-export.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const format = (searchParams.get("format") ?? "xlsx").toLowerCase();

    if (format === "csv") {
      const csv = buildEmployeeTemplateCsv();
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="employees-import-template.csv"',
          "Cache-Control": "no-store",
        },
      });
    }

    const buffer = await buildEmployeeTemplateXlsx();
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="employees-import-template.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET /api/employees/template error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to generate template" }, { status: 500 });
  }
}

