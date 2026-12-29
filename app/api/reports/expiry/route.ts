import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { buildExpiryReportXlsx } from "@/services/export-v2.service";

export async function GET() {
  try {
    await requireAdminApi();
    const buf = await buildExpiryReportXlsx();
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="Refined_Radiance_Document_Expiries.xlsx"',
      },
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not export document expiry report." }, { status: 500 })
    );
  }
}
