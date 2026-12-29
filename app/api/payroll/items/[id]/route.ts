import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { payrollAdjustmentSchema } from "@/lib/validation/v2";
import { updatePayrollItemAdjustment } from "@/services/payroll-v2.service";
import { ServiceError } from "@/services/supplier.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    const user = await requireAdminApi();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = payrollAdjustmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid adjustment values" },
        { status: 400 }
      );
    }
    const updated = await updatePayrollItemAdjustment(id, parsed.data, user.id);
    return NextResponse.json({ item: updated });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not save adjustment." }, { status: 500 })
    );
  }
}
