import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { supplierSchema } from "@/lib/validation/v2";
import {
  createSupplier,
  listSuppliers,
  ServiceError,
} from "@/services/supplier.service";

export async function GET(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const includeInactive = searchParams.get("includeInactive") !== "false";
    const suppliers = await listSuppliers(includeInactive);
    return NextResponse.json({ suppliers });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not load suppliers." }, { status: 500 })
    );
  }
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    const user = await requireAdminApi();
    const body = await request.json();
    const parsed = supplierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid supplier details" },
        { status: 400 }
      );
    }
    const supplier = await createSupplier(parsed.data, user.id);
    return NextResponse.json({ supplier }, { status: 201 });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not create supplier." }, { status: 500 })
    );
  }
}
