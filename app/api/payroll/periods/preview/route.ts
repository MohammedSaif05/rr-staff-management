import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { generateOrRefreshPayrollPreview } from "@/services/payroll-period.service";
import { ServiceError } from "@/services/employee.service";

const previewSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
});

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const admin = await requireAdminApi();
    const body = await request.json().catch(() => null);
    const parsed = previewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid period" },
        { status: 400 }
      );
    }

    const period = await generateOrRefreshPayrollPreview(
      parsed.data.year,
      parsed.data.month,
      admin.id
    );
    return NextResponse.json({ period });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/payroll/periods/preview error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json(
      { error: "Unable to generate payroll preview" },
      { status: 500 }
    );
  }
}

