import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { ServiceError } from "@/services/employee.service";
import {
  MAX_IMPORT_BYTES,
  previewEmployeeImportFile,
} from "@/services/employee-import-export.service";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    await requireAdminApi();
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Upload a .csv or .xlsx file using the 'file' field." },
        { status: 400 }
      );
    }

    if (file.size > MAX_IMPORT_BYTES) {
      return NextResponse.json(
        { error: "File exceeds the 5 MB upload limit." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const preview = await previewEmployeeImportFile(file.name, buffer);
    return NextResponse.json(preview);
  } catch (error) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/employees/import/preview error:", error instanceof Error ? error.message : "Unknown");
    return NextResponse.json(
      { error: "Unable to validate uploaded file" },
      { status: 500 }
    );
  }
}

