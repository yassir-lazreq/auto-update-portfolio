import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Pure webhook logic — signature verification and event classification.
 * Kept separate from the route handler so it can be unit-tested and reused.
 */

export function verifySignature(
  secret: string,
  body: string,
  signatureHeader: string | null
): boolean {
  if (!signatureHeader?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(body).digest("hex");
  const provided = signatureHeader.slice("sha256=".length);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(provided, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export type WebhookPayload = {
  action?: string;
  ref_type?: string;
  repository?: { name?: string; full_name?: string };
};

export type WebhookDecision = {
  invalidate: "none" | "repo" | "list";
  repo?: string;
};

/**
 * Decide what a webhook delivery invalidates. Only repositories belonging to
 * `username` trigger invalidation — a shared/org webhook must not flush the
 * cache for unrelated projects. Ping/star/issue events are acknowledged and
 * ignored.
 */
export function classifyWebhookEvent(
  event: string,
  payload: WebhookPayload,
  username: string
): WebhookDecision {
  const fullName = payload.repository?.full_name ?? "";
  const isOurs = !fullName || fullName.startsWith(`${username}/`);
  const repo = payload.repository?.name;

  if (event === "ping") return { invalidate: "none" };

  // A push or release can only change one repo — invalidate just it.
  if (isOurs && repo && (event === "push" || event === "release")) {
    return { invalidate: "repo", repo };
  }

  // Repository lifecycle events change the repo list itself.
  if (
    event === "repository" ||
    event === "public" ||
    ((event === "create" || event === "delete") && payload.ref_type === "repository")
  ) {
    return { invalidate: "list", repo };
  }

  return { invalidate: "none" };
}
