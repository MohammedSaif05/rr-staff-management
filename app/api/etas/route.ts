import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { getEtasSummaries } from "@/services/etas.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const now = new Date();
    const year = Number(searchParams.get("year") ?? now.getUTCFullYear());
    const month = Number(searchParams.get("month") ?? now.getUTCMonth() + 1);
    const data = await getEtasSummaries({
      year,
      month,
      supplierId: searchParams.get("supplierId") || undefined,
    });
    return NextResponse.json(data);
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not load ETAS summaries." }, { status: 500 })
    );
  }
}
