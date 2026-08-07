import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { getProfile } from "@/lib/config";
import { rateLimitByIp } from "@/lib/rate-limit";
import { invalidateRepo, invalidateRepoList } from "@/lib/sync";
import { classifyWebhookEvent, verifySignature, type WebhookPayload } from "@/lib/webhook";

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

  const { invalidate, repo } = classifyWebhookEvent(event, payload, getProfile().githubUsername);

  if (invalidate === "repo" && repo) {
    invalidateRepo(repo);
  } else if (invalidate === "list") {
    invalidateRepoList();
    if (repo) invalidateRepo(repo);
  }

  if (invalidate !== "none") {
    // Bust the runtime (unstable_cache) layer so the next request re-reads
    // the file cache, which we just trimmed.
    revalidateTag("github", "max");
    revalidatePath("/", "layout");
    revalidatePath("/projects");
    revalidatePath("/stats");
  }

  return NextResponse.json({
    ok: true,
    event,
    invalidated: invalidate !== "none",
  });
}

export async function GET() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}
