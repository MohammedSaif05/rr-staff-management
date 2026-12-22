import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

/**
 * Lightweight health endpoint confirming application liveness
 * and database reachability without exposing credentials or internal details.
 */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      {
        status: "degraded",
        database: "unreachable",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}

