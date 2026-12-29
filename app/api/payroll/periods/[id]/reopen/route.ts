import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { reopenPayrollPeriodV2 } from "@/services/payroll-v2.service";
import { ServiceError } from "@/services/supplier.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    const user = await requireAdminApi();
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as { reason?: string };
    await reopenPayrollPeriodV2(id, body.reason ?? "", user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not reopen payroll." }, { status: 500 })
    );
  }
}
