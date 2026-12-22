import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import {
  createOvertimeSchema,
  overtimeQuerySchema,
} from "@/lib/validation/overtime";
import {
  createOvertimeEntry,
  listOvertimeEntries,
} from "@/services/overtime.service";
import { ServiceError } from "@/services/employee.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const parsed = overtimeQuerySchema.safeParse({
      year: searchParams.get("year") ?? undefined,
      month: searchParams.get("month") ?? undefined,
      employeeId: searchParams.get("employeeId") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      category: searchParams.get("category") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid overtime query" },
        { status: 400 }
      );
    }

    const result = await listOvertimeEntries(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET /api/overtime error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to load overtime" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const admin = await requireAdminApi();
    const body = await request.json().catch(() => null);
    const parsed = createOvertimeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Invalid overtime entry",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const entry = await createOvertimeEntry(parsed.data, admin.id);
    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/overtime error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to create overtime entry" }, { status: 500 });
  }
}

