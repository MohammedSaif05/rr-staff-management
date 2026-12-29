import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import {
  commitRosterImport,
  type RosterImportPreview,
} from "@/services/roster.service";
import { ServiceError } from "@/services/supplier.service";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    const user = await requireAdminApi();
    const body = (await request.json()) as { preview?: RosterImportPreview };
    if (!body.preview || !Array.isArray(body.preview.rows)) {
      return NextResponse.json({ error: "Missing roster preview data." }, { status: 400 });
    }
    const result = await commitRosterImport(body.preview, user.id);
    return NextResponse.json({ result });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/roster/import/commit error:", err instanceof Error ? err.message : "Unknown");
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not save imported roster." }, { status: 500 })
    );
  }
}
