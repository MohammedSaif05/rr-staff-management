import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { buildRosterTemplateXlsx } from "@/services/roster.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const now = new Date();
    const year = Number(searchParams.get("year") ?? now.getUTCFullYear());
    const month = Number(searchParams.get("month") ?? now.getUTCMonth() + 1);
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
      return NextResponse.json({ error: "Invalid year or month." }, { status: 400 });
    }
    const buffer = await buildRosterTemplateXlsx({
      year,
      month,
      supplierId: searchParams.get("supplierId") || undefined,
      department: searchParams.get("department") || undefined,
    });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Shift_Roster_Template_${year}_${String(month).padStart(2, "0")}.xlsx"`,
      },
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not generate roster template." }, { status: 500 })
    );
  }
}
