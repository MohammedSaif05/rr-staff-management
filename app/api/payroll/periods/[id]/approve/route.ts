import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { approvePayrollPeriod } from "@/services/payroll-period.service";
import { ServiceError } from "@/services/employee.service";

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
    const period = await approvePayrollPeriod(id, admin.id);
    return NextResponse.json({ period });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/payroll/periods/[id]/approve error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to approve payroll" }, { status: 500 });
  }
}

