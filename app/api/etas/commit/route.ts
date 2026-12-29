import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { commitEtasImport, type EtasPreviewResult } from "@/services/etas.service";
import { ServiceError } from "@/services/supplier.service";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    const user = await requireAdminApi();
    const body = (await request.json()) as {
      preview?: EtasPreviewResult;
      supplierId?: string;
    };
    if (!body.preview || !Array.isArray(body.preview.rows)) {
      return NextResponse.json({ error: "Missing ETAS preview data." }, { status: 400 });
    }
    const result = await commitEtasImport(
      body.preview,
      { supplierId: body.supplierId || undefined },
      user.id
    );
    return NextResponse.json({ result });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not save ETAS data." }, { status: 500 })
    );
  }
}
