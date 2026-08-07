import { NextResponse } from "next/server";
import { readFileSync } from "node:fs";
import { getResumeFile } from "@/lib/config";

export const dynamic = "force-dynamic";

/**
 * Serves the resume when `private/resume.pdf` (or the example twin) exists.
 * When no resume is configured the route 404s and the UI hides the button —
 * nothing inside private/ is exposed unless explicitly intended.
 */
export async function GET() {
  const file = getResumeFile();
  if (!file) {
    return new NextResponse("No resume configured", { status: 404 });
  }
  const data = readFileSync(file);
  return new NextResponse(data, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="resume.pdf"',
      "Cache-Control": "public, max-age=3600",
    },
  });
}