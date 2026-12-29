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
    const authRes = authErrorResponse(err);
    if (authRes) return authRes;
    const msg = err instanceof Error ? err.message : "Unknown error";
    console.error("POST /api/employees/import/commit error:", msg);
    const code = (err as { code?: string })?.code;
    if (code === "P2002") {
      return NextResponse.json(
        { error: "One or more records have a duplicate T-Card, RRC ID, or supplier name." },
        { status: 409 }
      );
    }
    if (code === "P2028") {
      return NextResponse.json(
        { error: "The import took longer than expected. Please try again." },
        { status: 504 }
      );
    }
    return NextResponse.json({ error: "Could not complete import. Please verify your file and try again." }, { status: 500 });
  }
}
