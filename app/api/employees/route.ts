import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { employeeUpsertSchema } from "@/lib/validation/v2";
import {
  createEmployeeV2,
  listEmployeesV2,
} from "@/services/employee-v2.service";
import { ServiceError } from "@/services/supplier.service";
import type { EmploymentStatus } from "@/generated/prisma/client";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");
    const status =
      statusParam === "ACTIVE" || statusParam === "INACTIVE" || statusParam === "TERMINATED"
        ? (statusParam as EmploymentStatus)
        : "ALL";
    const data = await listEmployeesV2({
      search: searchParams.get("search") ?? undefined,
      supplierId: searchParams.get("supplierId") || undefined,
      department: searchParams.get("department") || undefined,
      status,
      page: Number(searchParams.get("page") ?? 1) || 1,
      pageSize: Number(searchParams.get("pageSize") ?? 25) || 25,
    });
    return NextResponse.json(data);
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not load employees." }, { status: 500 })
    );
  }
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    const user = await requireAdminApi();
    const body = await request.json();
    const parsed = employeeUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid employee details" },
        { status: 400 }
      );
    }
    const employee = await createEmployeeV2(
      parsed.data as unknown as Record<string, unknown>,
      user.id
    );
    return NextResponse.json({ employee }, { status: 201 });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not create employee." }, { status: 500 })
    );
  }
}
