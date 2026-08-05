import { afterEach, describe, expect, it, vi } from "vitest";
import { validateEnv } from "@/lib/env";

function withEnv(env: Record<string, string | undefined>, nodeEnv: string, fn: () => void) {
  const original = { ...process.env };
  const originalNodeEnv = process.env.NODE_ENV;
  const proc = process.env as unknown as Record<string, string | undefined>;
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete proc[key];
    else proc[key] = value;
  }
  proc.NODE_ENV = nodeEnv;
  try {
    fn();
  } finally {
    process.env = original;
    proc.NODE_ENV = originalNodeEnv;
  }
}

describe("validateEnv", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("accepts a clean environment", () => {
    withEnv(
      {
        NEXT_PUBLIC_SITE_URL: "https://yassir.dev",
        ADMIN_PASSWORD: "a-long-enough-password",
        WEBHOOK_SECRET: "a-long-enough-webhook-secret",
      },
      "production",
      () => {
        expect(() => validateEnv()).not.toThrow();
      }
    );
  });

  it("treats empty strings as unset", () => {
    withEnv({ ADMIN_PASSWORD: "", WEBHOOK_SECRET: "" }, "production", () => {
      expect(() => validateEnv()).not.toThrow();
    });
  });

  it("throws in production when a set secret is too short", () => {
    withEnv({ ADMIN_PASSWORD: "short" }, "production", () => {
      expect(() => validateEnv()).toThrow(/ADMIN_PASSWORD/);
    });
  });

  it("throws in production for an invalid URL", () => {
    withEnv({ NEXT_PUBLIC_SITE_URL: "not-a-url" }, "production", () => {
      expect(() => validateEnv()).toThrow(/NEXT_PUBLIC_SITE_URL/);
    });
  });

  it("only warns in development", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    withEnv({ ADMIN_PASSWORD: "short" }, "development", () => {
      expect(() => validateEnv()).not.toThrow();
      expect(warn).toHaveBeenCalled();
    });
  });

  it("warns (but does not fail) when recommended envs are missing in production", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    withEnv({}, "production", () => {
      expect(() => validateEnv()).not.toThrow();
      const message = warn.mock.calls.map((c) => String(c[0])).join("\n");
      expect(message).toContain("GITHUB_TOKEN");
      expect(message).toContain("NEXT_PUBLIC_SITE_URL");
    });
  });
});
