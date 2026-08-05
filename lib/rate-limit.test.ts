import { describe, expect, it } from "vitest";
import { checkRateLimit, ROUTE_LIMITS, rateLimitByIp } from "@/lib/rate-limit";

const MINUTE = 60_000;

describe("checkRateLimit", () => {
  it("allows requests under the limit", () => {
    const window = { limit: 3, windowMs: MINUTE };
    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit("k", window, 1_000_000)).toBeNull();
    }
  });

  it("returns a 429 response past the limit with Retry-After", async () => {
    const window = { limit: 2, windowMs: MINUTE };
    checkRateLimit("k-429", window, 1_000_000);
    checkRateLimit("k-429", window, 1_000_000);
    const blocked = checkRateLimit("k-429", window, 1_000_000);
    expect(blocked).not.toBeNull();
    expect(blocked?.status).toBe(429);
    expect(blocked?.headers.get("Retry-After")).toBeTruthy();
    expect(blocked?.headers.get("Cache-Control")).toBe("no-store");
    const body = JSON.parse((await blocked?.text()) || "{}");
    expect(body).toHaveProperty("error");
  });

  it("slots requests outside the sliding window again", () => {
    const window = { limit: 1, windowMs: MINUTE };
    checkRateLimit("k-slots", window, 1_000_000);
    expect(checkRateLimit("k-slots", window, 1_000_000 + MINUTE + 1)).toBeNull();
  });

  it("keeps keys isolated", () => {
    const window = { limit: 1, windowMs: MINUTE };
    checkRateLimit("a", window, 1_000_000);
    expect(checkRateLimit("b", window, 1_000_000)).toBeNull();
    expect(checkRateLimit("a", window, 1_000_000)).not.toBeNull();
  });

  it("reports Retry-After based on the oldest request in the window", () => {
    const window = { limit: 1, windowMs: 60_000 };
    checkRateLimit("k-retry", window, 1_000_000);
    const blocked = checkRateLimit("k-retry", window, 1_000_000 + 30_000);
    expect(blocked?.headers.get("Retry-After")).toBe("30");
  });
});

describe("rateLimitByIp", () => {
  it("uses the route configuration and the client IP", () => {
    const request = new Request("http://localhost/api/admin", {
      headers: { "x-forwarded-for": "203.0.113.9" },
    });
    const limit = ROUTE_LIMITS.admin.limit;
    for (let i = 0; i < limit; i++) {
      expect(rateLimitByIp(request, "admin")).toBeNull();
    }
    expect(rateLimitByIp(request, "admin")?.status).toBe(429);
  });

  it("treats different IPs independently", () => {
    const a = new Request("http://localhost/api/admin", {
      headers: { "x-forwarded-for": "203.0.113.1" },
    });
    const b = new Request("http://localhost/api/admin", {
      headers: { "x-forwarded-for": "203.0.113.2" },
    });
    rateLimitByIp(a, "admin");
    expect(rateLimitByIp(b, "admin")).toBeNull();
  });

  it("falls back to the first forwarded address", () => {
    const request = new Request("http://localhost/x", {
      headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" },
    });
    rateLimitByIp(request, "contact");
    // a second request from the same first hop hits the contact limit of 5
    for (let i = 0; i < 4; i++) rateLimitByIp(request, "contact");
    expect(rateLimitByIp(request, "contact")?.status).toBe(429);
  });

  it("returns null for unknown routes", () => {
    const request = new Request("http://localhost/");
    expect(rateLimitByIp(request, "unknown" as never)).toBeNull();
  });
});
