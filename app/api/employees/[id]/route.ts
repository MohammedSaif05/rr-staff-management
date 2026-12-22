import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { updateEmployeeSchema } from "@/lib/validation/employee";
import {
  getEmployeeById,
  ServiceError,
  updateEmployee,
} from "@/services/employee.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminApi();
    const { id } = await context.params;
    const employee = await getEmployeeById(id);
    return NextResponse.json({ employee });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("GET /api/employees/[id] error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to load employee" }, { status: 500 });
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
    const admin = await requireAdminApi();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = updateEmployeeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Invalid employee update",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const employee = await updateEmployee(id, parsed.data, admin.id);
    return NextResponse.json({ employee });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("PATCH /api/employees/[id] error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to update employee" }, { status: 500 });
  }
}

