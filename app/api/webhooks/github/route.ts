import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { site } from "@/config/site";
import { rateLimitByIp } from "@/lib/rate-limit";
import { invalidateRepo, invalidateRepoList } from "@/lib/sync";

/**
 * GitHub webhook endpoint — the real-time half of the sync engine.
 *
 * Configure a webhook in GitHub → your repo settings → Webhooks:
 *   - Payload URL:   https://<your-site>/api/webhooks/github
 *   - Content type:  application/json
 *   - Secret:        the value of WEBHOOK_SECRET
 *   - Events:        push, releases, repository (plus the "Let me select
 *                    individual events" list: create, delete, public)
 *
 * Every delivery is verified with HMAC-SHA256 (x-hub-signature-256) before
 * any state is touched. Unrelated events (stars, issue comments, …) are
 * acknowledged and ignored.
 */
function verifySignature(secret: string, body: string, signatureHeader: string | null): boolean {
  if (!signatureHeader?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(body).digest("hex");
  const provided = signatureHeader.slice("sha256=".length);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(provided, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

type WebhookPayload = {
  action?: string;
  ref_type?: string;
  repository?: { name?: string; full_name?: string };
};

export async function POST(request: Request) {
  const limited = rateLimitByIp(request, "webhook");
  if (limited) return limited;

  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Webhook not configured — set WEBHOOK_SECRET." },
      { status: 503 }
    );
  }

  const body = await request.text();
  if (!verifySignature(secret, body, request.headers.get("x-hub-signature-256"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const event = request.headers.get("x-github-event") ?? "";
  let payload: WebhookPayload;
  try {
    payload = JSON.parse(body) as WebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  // Only act on repositories belonging to this portfolio's owner. This keeps
  // a shared/org webhook from invalidating unrelated projects.
  const fullName = payload.repository?.full_name ?? "";
  const isOurs = !fullName || fullName.startsWith(`${site.githubUsername}/`);
  const repo = payload.repository?.name;

  if (event === "ping") {
    return NextResponse.json({ ok: true, event: "ping" });
  }

  let invalidated = false;

  // A push or release can only change one repo — invalidate just it.
  if (isOurs && repo && (event === "push" || event === "release")) {
    invalidateRepo(repo);
    invalidated = true;
  }

  // Repository lifecycle events change the repo list itself.
  if (
    event === "repository" ||
    event === "public" ||
    ((event === "create" || event === "delete") && payload.ref_type === "repository")
  ) {
    invalidateRepoList();
    if (repo) invalidateRepo(repo);
    invalidated = true;
  }

  if (invalidated) {
    // Bust the runtime (unstable_cache) layer so the next request re-reads
    // the file cache, which we just trimmed.
    revalidateTag("github", "max");
    revalidatePath("/", "layout");
    revalidatePath("/projects");
    revalidatePath("/stats");
  }

  return NextResponse.json({ ok: true, event, invalidated });
}

export async function GET() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}
