import * as Sentry from "@sentry/nextjs";

/**
 * Client-side Sentry. No-op unless SENTRY_DSN is configured (see .env.example),
 * so local development and deployments without an account run uninstrumented.
 */
const dsn = process.env.SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV,
    tracesSampleRate: process.env.NODE_ENV === "production" ? 0.2 : 0,
    debug: false,
  });
}