import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { ServiceError } from "@/services/employee.service";
import {
  commitEmployeeImport,
  MAX_IMPORT_ROWS,
} from "@/services/employee-import-export.service";

const commitSchema = z.object({
  rows: z
    .array(
      z.object({
        employeeCode: z.string(),
        fullName: z.string(),
        joiningDate: z.string(),
        basicMonthlySalary: z.string(),
        phone: z.string().optional(),
        email: z.string().optional(),
        department: z.string().optional(),
        designation: z.string().optional(),
        overtimeMethod: z.string().optional(),
        overtimeRate: z.string().optional(),
      })
    )
    .min(1, "No rows to import")
    .max(MAX_IMPORT_ROWS, `Maximum ${MAX_IMPORT_ROWS} rows per upload`),
});

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const admin = await requireAdminApi();
    const body = await request.json().catch(() => null);
    const parsed = commitSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid import payload" },
        { status: 400 }
      );
    }

    const summary = await commitEmployeeImport(parsed.data.rows, admin.id);
    return NextResponse.json(summary, { status: 201 });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/employees/import/commit error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json(
      { error: "Unable to complete employee import" },
      { status: 500 }
    );
  }
}

