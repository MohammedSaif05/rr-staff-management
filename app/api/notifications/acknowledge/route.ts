import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { acknowledgeExpiryAlert } from "@/services/expiry-notification.service";
import { requiredDateSchema } from "@/lib/validation/v2";

const schema = z.object({
  employeeId: z.string().min(1),
  docType: z.enum(["PASSPORT", "QID", "MOI"]),
  expiryDate: requiredDateSchema,
});

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    const user = await requireAdminApi();
    const body = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid alert identifier." }, { status: 400 });
    }
    await acknowledgeExpiryAlert(parsed.data, user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not acknowledge alert." }, { status: 500 })
    );
  }
}
