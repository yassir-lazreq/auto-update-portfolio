import { NextResponse } from "next/server";
import "@/lib/env";
import { rateLimitByIp } from "@/lib/rate-limit";
import { incrementViews } from "@/lib/views";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const limited = rateLimitByIp(request, "views");
  if (limited) return limited;
  const { slug } = await params;
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
  }
  const views = await incrementViews(slug);
  return NextResponse.json({ views });
}
