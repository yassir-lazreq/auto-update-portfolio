import { z } from "zod";

/**
 * Central environment validation — runs once per process on first import
 * (see the side-effect call at the bottom; modules import `@/lib/env`).
 *
 * Rules:
 *  - Envs that are SET but invalid fail fast: in production a throw with a
 *    precise message (surfaces during `next build` and at runtime), in
 *    development a warning.
 *  - Missing envs are fine — they simply disable the feature. Empty strings
 *    are treated as unset so `.env.example` placeholders stay harmless.
 *  - A few envs are recommended in production (GITHUB_TOKEN for quota,
 *    NEXT_PUBLIC_SITE_URL for sitemap/og); missing them only warns.
 */

const unset = (value: string | undefined) =>
  value === undefined || value.trim() === "" ? undefined : value;

const optionalString = (min: number) => z.string().min(min).optional();
const optionalUrl = z.url().optional();

const schema = z.object({
  NEXT_PUBLIC_SITE_URL: optionalUrl,
  PRIVATE_CONFIG_DIR: z.string().min(1).optional(),
  GITHUB_TOKEN: optionalString(20),
  GITHUB_REPO: z.string().min(3).optional(),
  GITHUB_BRANCH: optionalString(1),
  ADMIN_PASSWORD: optionalString(8),
  REVALIDATE_SECRET: optionalString(16),
  WEBHOOK_SECRET: optionalString(16),
  RESEND_API_KEY: optionalString(10),
  OPENAI_API_KEY: optionalString(10),
  KV_REST_API_URL: optionalUrl,
  KV_REST_API_TOKEN: optionalString(10),
  SENTRY_DSN: optionalString(20),
  SENTRY_ORG: optionalString(1),
  SENTRY_PROJECT: optionalString(1),
  SENTRY_AUTH_TOKEN: optionalString(20),
});

const RECOMMENDED_IN_PRODUCTION = [
  "NEXT_PUBLIC_SITE_URL",
  "GITHUB_TOKEN",
] as const;

export function validateEnv(): void {
  const raw: Record<string, string | undefined> = {};
  for (const key of Object.keys(schema.shape)) {
    raw[key] = unset(process.env[key]);
  }

  const result = schema.safeParse(raw);
  const problems: string[] = [];
  if (!result.success) {
    const flattened = result.error.flatten();
    for (const [key, messages] of Object.entries(flattened.fieldErrors)) {
      for (const message of messages ?? []) {
        problems.push(`${key}: ${message}`);
      }
    }
  }

  const warnings: string[] = [];
  if (process.env.NODE_ENV === "production") {
    for (const key of RECOMMENDED_IN_PRODUCTION) {
      if (!raw[key]) warnings.push(`${key}: recommended in production (currently unset)`);
    }
  }

  if (problems.length > 0) {
    const label = `Environment validation failed:\n${problems.map((p) => `  - ${p}`).join("\n")}`;
    if (process.env.NODE_ENV === "production") {
      throw new Error(label);
    }
    console.warn(label);
  }
  if (warnings.length > 0) {
    console.warn(`Environment warnings:\n${warnings.map((w) => `  - ${w}`).join("\n")}`);
  }
}

// Side effect: validate once per process when any server module imports
// this file. Server-only — never import from a client component.
if (typeof window === "undefined") {
  validateEnv();
}
