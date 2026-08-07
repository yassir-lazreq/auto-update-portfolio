import { timingSafeEqual } from "node:crypto";

/**
 * Constant-time string comparison for shared secrets (admin token,
 * revalidation secret). Fails fast on a length mismatch, which is safe
 * here because the lengths of these secrets are not sensitive.
 * Server-only — never import from a client component.
 */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf-8");
  const right = Buffer.from(b, "utf-8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}