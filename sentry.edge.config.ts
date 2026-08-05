import * as Sentry from "@sentry/nextjs";

/**
 * Edge runtime Sentry. No-op unless SENTRY_DSN is configured this app has no
 * edge routes today, but keeping the config means the SDK never logs a
 * missing-loader warning if one appears later.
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