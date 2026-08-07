import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import "@/lib/env";
import { rateLimitByIp } from "@/lib/rate-limit";
import { safeEqual } from "@/lib/secure-compare";

/**
 * On-demand revalidation endpoint.
 * Call with `x-revalidate-secret` header matching REVALIDATE_SECRET.
 * Used by the GitHub Actions workflow (cron + on push) and GitHub webhooks.
 */
export async function POST(request: Request) {
  const limited = rateLimitByIp(request, "revalidate");
  if (limited) return limited;
  const secret = request.headers.get("x-revalidate-secret");
  if (!process.env.REVALIDATE_SECRET || !secret || !safeEqual(secret, process.env.REVALIDATE_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    revalidateTag("github", "max");
    revalidatePath("/", "layout");
    revalidatePath("/projects");
    revalidatePath("/stats");
    return NextResponse.json({ revalidated: true, at: new Date().toISOString() });
  } catch (error) {
    // Never surface internal details (e.g. cache-layer errors) to the caller.
    console.error("Revalidation failed:", error);
    return NextResponse.json({ revalidated: false, error: "Revalidation failed" }, { status: 500 });
  }
}
