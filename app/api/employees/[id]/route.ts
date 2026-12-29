import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { employeeUpsertSchema } from "@/lib/validation/v2";
import {
  getEmployeeDetailV2,
  updateEmployeeV2,
} from "@/services/employee-v2.service";
import { ServiceError } from "@/services/supplier.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminApi();
    const { id } = await context.params;
    const employee = await getEmployeeDetailV2(id);
    return NextResponse.json({ employee });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not load employee." }, { status: 500 })
    );
  }
}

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
    const parsed = employeeUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid employee details" },
        { status: 400 }
      );
    }
    const employee = await updateEmployeeV2(
      id,
      parsed.data as unknown as Record<string, unknown>,
      user.id
    );
    return NextResponse.json({ employee });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not update employee." }, { status: 500 })
    );
  }
}
