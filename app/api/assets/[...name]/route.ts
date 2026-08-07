import { NextResponse } from "next/server";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { EXAMPLE_DIR, getConfigDir, getImages } from "@/lib/config";

export const dynamic = "force-dynamic";

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const SAFE_NAME = /^[a-zA-Z0-9._-]+$/;

/**
 * Serves images from `<confdir>/images/`. Only stems auto-detected by
 * getImages() are servable — there is no free file listing and no traversal:
 * a request must match an allow-listed stem exactly.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string[] }> }
) {
  const { name: segments } = await params;
  const stem = segments.length === 1 ? segments[0] : null;
  if (!stem || !SAFE_NAME.test(stem)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const allowed = getImages();
  if (!(stem in allowed)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const dirs = [
    path.join(getConfigDir(), "images"),
    ...(getConfigDir() === EXAMPLE_DIR ? [] : [path.join(EXAMPLE_DIR, "images")]),
  ];

  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir)) {
      const ext = path.extname(entry).toLowerCase();
      if (!MIME_BY_EXT[ext]) continue;
      if (path.basename(entry).replace(/\.[^.]+$/, "") === stem) {
        const data = readFileSync(path.join(dir, entry));
        return new NextResponse(data, {
          headers: {
            "Content-Type": MIME_BY_EXT[ext],
            "Cache-Control": "public, max-age=3600",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }
    }
  }

  return new NextResponse("Not found", { status: 404 });
}