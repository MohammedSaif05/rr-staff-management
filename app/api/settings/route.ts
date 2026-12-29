import { NextResponse } from "next/server";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { v2SettingsSchema } from "@/lib/validation/v2";
import { getV2Settings, updateV2Settings } from "@/services/settings-v2.service";

export async function GET() {
  try {
    await requireAdminApi();
    const settings = await getV2Settings();
    return NextResponse.json({ settings });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not load settings." }, { status: 500 })
    );
  }
}

export async function PATCH(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    const user = await requireAdminApi();
    const body = await request.json();
    const parsed = v2SettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid settings" },
        { status: 400 }
      );
    }
    const settings = await updateV2Settings(parsed.data, user.id);
    return NextResponse.json({ settings });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not update settings." }, { status: 500 })
    );
  }
}
