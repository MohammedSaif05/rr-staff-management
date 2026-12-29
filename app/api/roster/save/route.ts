import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { bulkRosterSaveSchema } from "@/lib/validation/v2";
import { saveRosterChanges } from "@/services/roster.service";
import { ServiceError } from "@/services/supplier.service";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    const user = await requireAdminApi();
    const body = await request.json();
    const parsed = bulkRosterSaveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid roster changes" },
        { status: 400 }
      );
    }
    const result = await saveRosterChanges(parsed.data, user.id);
    return NextResponse.json({ result });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not save shift roster." }, { status: 500 })
    );
  }
}
