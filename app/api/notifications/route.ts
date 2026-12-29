import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminApi } from "@/lib/permissions/require-admin";
import { getDocumentExpiryAlerts } from "@/services/expiry-notification.service";

export async function GET() {
  try {
    await requireAdminApi();
    const alerts = await getDocumentExpiryAlerts();
    return NextResponse.json(alerts);
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not load document alerts." }, { status: 500 })
    );
  }
}
