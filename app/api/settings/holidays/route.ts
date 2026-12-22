import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { createPublicHolidaySchema } from "@/lib/validation/attendance";
import {
  createPublicHoliday,
  listPublicHolidays,
} from "@/services/settings.service";
import { ServiceError } from "@/services/employee.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const yearParam = searchParams.get("year");
    const year =
      yearParam && /^\d{4}$/.test(yearParam) ? Number(yearParam) : undefined;
    const holidays = await listPublicHolidays(year);
    return NextResponse.json({ holidays });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET /api/settings/holidays error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to load holidays" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const admin = await requireAdminApi();
    const body = await request.json().catch(() => null);
    const parsed = createPublicHolidaySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid holiday details" },
        { status: 400 }
      );
    }

    const holiday = await createPublicHoliday(parsed.data, admin.id);
    return NextResponse.json({ holiday }, { status: 201 });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/settings/holidays error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to add public holiday" }, { status: 500 });
  }
}

