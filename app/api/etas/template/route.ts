import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { buildEtasTemplateXlsx } from "@/services/etas.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const now = new Date();
    const year = Number(searchParams.get("year") ?? now.getUTCFullYear());
    const month = Number(searchParams.get("month") ?? now.getUTCMonth() + 1);
    const supplierId = searchParams.get("supplierId") || undefined;
    const buffer = await buildEtasTemplateXlsx({ year, month, supplierId });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="ETAS_Template_${year}_${String(month).padStart(2, "0")}.xlsx"`,
      },
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not generate ETAS template." }, { status: 500 })
    );
  }
}
