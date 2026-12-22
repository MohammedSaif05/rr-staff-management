import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { createSalaryHistorySchema } from "@/lib/validation/employee";
import { addSalaryHistory, ServiceError } from "@/services/employee.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const admin = await requireAdminApi();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = createSalaryHistorySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Invalid salary record",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const employee = await addSalaryHistory(id, parsed.data, admin.id);
    return NextResponse.json({ employee }, { status: 201 });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(
      "POST /api/employees/[id]/salary-history error:",
      error instanceof Error ? error.message : "Unknown"
    );
    return NextResponse.json(
      { error: "Unable to save salary history" },
      { status: 500 }
    );
  }
}

