import { NextResponse } from "next/server";

/**
 * Liveness probe for uptime monitors and load balancers. Always succeeds as
 * long as the server is up; deliberately exempt from the rate limiter so
 * monitoring agents are never throttled.
 */
export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      ts: new Date().toISOString(),
      uptime: Math.round(process.uptime()),
      version: "1.0.0",
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}