import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import {
  commitEmployeeImport,
  type ParsedEmployeeImportRow,
} from "@/services/employee-excel.service";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    const user = await requireAdminApi();
    const body = (await request.json()) as {
      rows?: ParsedEmployeeImportRow[];
      createMissingSuppliers?: boolean;
    };
    if (!Array.isArray(body.rows) || body.rows.length === 0) {
      return NextResponse.json({ error: "No rows provided to import." }, { status: 400 });
    }
    const result = await commitEmployeeImport(
      body.rows,
      { createMissingSuppliers: Boolean(body.createMissingSuppliers) },
      user.id
    );
    return NextResponse.json({ result });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not complete import." }, { status: 500 })
    );
  }
}
