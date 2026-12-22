import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { reopenPayrollPeriod } from "@/services/payroll-period.service";
import { ServiceError } from "@/services/employee.service";

const reopenSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Enter a reason (at least 5 characters) to reopen payroll")
    .max(500),
});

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
    const parsed = reopenSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid reason" },
        { status: 400 }
      );
    }

    const period = await reopenPayrollPeriod(id, parsed.data.reason, admin.id);
    return NextResponse.json({ period });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/payroll/periods/[id]/reopen error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to reopen payroll" }, { status: 500 });
  }
}

