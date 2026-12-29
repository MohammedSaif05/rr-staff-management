import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { previewEmployeeImport } from "@/services/employee-excel.service";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    await requireAdminApi();
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Select an Excel or CSV file to upload." }, { status: 400 });
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "File size must be under 10 MB." }, { status: 400 });
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".xlsx") && !lower.endsWith(".csv")) {
      return NextResponse.json({ error: "Upload a .xlsx or .csv file." }, { status: 400 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const preview = await previewEmployeeImport(file.name, buffer);
    return NextResponse.json({ preview });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json(
        { error: err instanceof Error ? err.message : "Could not read file." },
        { status: 400 }
      )
    );
  }
}
