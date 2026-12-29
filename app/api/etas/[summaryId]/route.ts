import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authErrorResponse,
  requireAdminApi,
  verifySameOrigin,
} from "@/lib/permissions/require-admin";
import { updateEtasConfirmedOff } from "@/services/etas.service";
import { isDecimal } from "@/lib/validation/v2";
import { ServiceError } from "@/services/supplier.service";

const schema = z.object({
  confirmedOffDays: z
    .string()
    .trim()
    .refine((v) => isDecimal(v, { allowZero: true, maxDecimals: 2, max: "31" }), "Enter valid OFF days (0–31)"),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ summaryId: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  try {
    const user = await requireAdminApi();
    const { summaryId } = await context.params;
    const body = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid OFF days" },
        { status: 400 }
      );
    }
    const result = await updateEtasConfirmedOff(
      summaryId,
      parsed.data.confirmedOffDays,
      user.id
    );
    return NextResponse.json({ result });
  } catch (err) {
    if (err instanceof ServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return (
      authErrorResponse(err) ??
      NextResponse.json({ error: "Could not update OFF days." }, { status: 500 })
    );
  }
}
