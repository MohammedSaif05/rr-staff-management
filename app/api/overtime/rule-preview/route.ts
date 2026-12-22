import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import {
  calendarDateSchema,
  overtimeCategorySchema,
} from "@/lib/validation/employee";
import { previewOvertimeCalculation } from "@/services/overtime.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const employeeId = searchParams.get("employeeId") ?? "";
    const dateRaw = searchParams.get("date") ?? "";
    const minutesRaw = Number(searchParams.get("minutes") ?? "60");
    const categoryRaw = searchParams.get("category") ?? "NORMAL_DAY";

    const parsedDate = calendarDateSchema.safeParse(dateRaw);
    const parsedCategory = overtimeCategorySchema.safeParse(categoryRaw);

    if (
      !employeeId ||
      !parsedDate.success ||
      !parsedCategory.success ||
      !Number.isInteger(minutesRaw) ||
      minutesRaw <= 0 ||
      minutesRaw > 1440
    ) {
      return NextResponse.json(
        { error: "Invalid preview parameters" },
        { status: 400 }
      );
    }

    const preview = await previewOvertimeCalculation({
      employeeId,
      overtimeDate: parsedDate.data,
      durationMinutes: minutesRaw,
      category: parsedCategory.data,
    });
    return NextResponse.json(preview);
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error("GET /api/overtime/rule-preview error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json({ error: "Unable to preview rule" }, { status: 500 });
  }
}

