import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { updateSettingsSchema } from "@/lib/validation/attendance";
import {
  getCompanySettings,
  updateCompanySettings,
} from "@/services/settings.service";
import { ServiceError } from "@/services/employee.service";

export async function GET() {
  try {
    await requireAdminApi();
    const settings = await getCompanySettings();
    return NextResponse.json({ settings });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET /api/settings error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to load settings" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const admin = await requireAdminApi();
    const body = await request.json().catch(() => null);
    const parsed = updateSettingsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Invalid settings values",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const settings = await updateCompanySettings(
      {
        ...parsed.data,
        weeklyOffConfiguration: {
          ...parsed.data.weeklyOffConfiguration,
          ...(parsed.data.weeklyOffConfiguration.mode !== "UNCONFIGURED" &&
          parsed.data.weeklyOffConfiguration.effectiveFrom
            ? { effectiveFrom: parsed.data.weeklyOffConfiguration.effectiveFrom }
            : {}),
        } as Parameters<typeof updateCompanySettings>[0]["weeklyOffConfiguration"],
      },
      admin.id
    );
    return NextResponse.json({ settings });
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("PATCH /api/settings error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to save settings" }, { status: 500 });
  }
}

