import { NextResponse } from "next/server";
import { incrementViews } from "@/lib/views";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
  }
  const views = await incrementViews(slug);
  return NextResponse.json({ views });
}
