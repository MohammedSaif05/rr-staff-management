import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUser, type AuthenticatedUser } from "@/lib/auth/session";

export class AuthorizationError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AuthorizationError";
    this.status = status;
  }
}

/**
 * Use inside protected Server Components / layouts.
 */
export async function requireAdminPage(): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "ADMIN") {
    redirect("/login");
  }
  return user;
}

/**
 * Use inside protected Route Handlers / API routes.
 */
export async function requireAdminApi(): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthorizationError("Authentication required", 401);
  }
  if (user.role !== "ADMIN") {
    throw new AuthorizationError("Forbidden", 403);
  }
  return user;
}

/**
 * Verifies same-origin for state-changing requests to mitigate CSRF.
 */
export function verifySameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    // Non-browser clients or same-origin requests without Origin header;
    // rely on SameSite=Lax cookie. Reject if Sec-Fetch-Site says cross-site.
    return request.headers.get("sec-fetch-site") !== "cross-site";
  }

  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return false;

  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

export function authErrorResponse(error: unknown): NextResponse | null {
  if (error instanceof AuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return null;
}

