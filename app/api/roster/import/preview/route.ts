import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { previewRosterImport } from "@/services/roster.service";
import { ServiceError } from "@/services/supplier.service";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    await requireAdminApi();
    const formData = await request.formData();
    const file = formData.get("file");
    const year = Number(formData.get("year"));
    const month = Number(formData.get("month"));
    const supplierId = String(formData.get("supplierId") || "") || undefined;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Select a Shift Roster Excel file (.xlsx)." }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      return NextResponse.json({ error: "Upload an Excel .xlsx file." }, { status: 400 });
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "File size must be under 10 MB." }, { status: 400 });
    }
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
      return NextResponse.json({ error: "Select a valid month and year." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const preview = await previewRosterImport({
      year,
      month,
      fileName: file.name,
      buffer,
      supplierId,
    });
    return NextResponse.json({ preview });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not read roster file." }, { status: 400 })
    );
  }
}
