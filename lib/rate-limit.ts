/**
 * In-memory sliding-window rate limiter for API routes.
 *
 * Deliberately dependency-free and per-process: on a single instance
 * (self-hosted, dev, `next start`) it is fully effective; on serverless
 * platforms each isolate has its own state, so treat it as a defense-in-depth
 * layer there (Vercel's platform-level rate limiting or Upstash is the
 * authoritative guard for that topology).
 */

type Window = { limit: number; windowMs: number };

export const ROUTE_LIMITS: Record<string, Window> = {
  admin: { limit: 20, windowMs: 60_000 },
  contact: { limit: 5, windowMs: 60_000 },
  views: { limit: 10, windowMs: 60_000 },
  revalidate: { limit: 10, windowMs: 60_000 },
  webhook: { limit: 60, windowMs: 60_000 },
  ai: { limit: 12, windowMs: 60_000 },
};

const buckets = new Map<string, number[]>();
const MAX_BUCKETS = 10_000;

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() ?? "unknown";
  return request.headers.get("x-real-ip") ?? "unknown";
}

function evictExpired(now: number, windowMs: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, timestamps] of buckets) {
    if (timestamps.length === 0 || now - timestamps[timestamps.length - 1] > windowMs) {
      buckets.delete(key);
    }
  }
}

/**
 * Record one hit for `key`. Returns `null` when the call is allowed,
 * otherwise a 429 Response with a Retry-After header.
 */
export function checkRateLimit(
  key: string,
  window: Window,
  now = Date.now()
): Response | null {
  const timestamps = (buckets.get(key) ?? []).filter((t) => now - t < window.windowMs);
  if (timestamps.length >= window.limit) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((timestamps[0] + window.windowMs - now) / 1000)
    );
    buckets.set(key, timestamps);
    return new Response(
      JSON.stringify({
        error: "Too many requests — please slow down and try again shortly.",
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    );
  }
  timestamps.push(now);
  evictExpired(now, window.windowMs);
  buckets.set(key, timestamps);
  return null;
}

/** Convenience wrapper: rate limit by client IP for a named route. */
export function rateLimitByIp(request: Request, route: keyof typeof ROUTE_LIMITS): Response | null {
  const window = ROUTE_LIMITS[route];
  if (!window) return null;
  return checkRateLimit(`${route}:${clientIp(request)}`, window);
}
