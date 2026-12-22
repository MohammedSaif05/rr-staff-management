import { NextResponse } from "next/server";
import { revokeCurrentSession } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/permissions/require-admin";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    await revokeCurrentSession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Logout error:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Unable to sign out" }, { status: 500 });
  }
}

