import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const isDev = process.env.NODE_ENV !== "production";

// Static-friendly CSP. Note the deliberate `'unsafe-inline'` for scripts:
// Next.js nonces require dynamic rendering, which would destroy the ISR /
// static-prerendering architecture of this site (all 48 pages are prerendered
// at build time, when no request nonce exists). `'unsafe-inline'` keeps the
// RSC bootstrap working while still hardening everything else: no external
// script origins besides Vercel Analytics, no frames, no base-uri smuggling,
// no objects/plugins, no mixed content (production).
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : " https://va.vercel.com"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://avatars.githubusercontent.com https://github.com https://raw.githubusercontent.com https://camo.githubusercontent.com https://opengraph.githubassets.com https://repository-images.githubusercontent.com https://images.unsplash.com",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? "" : " https://va.vercel.com"}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Server functions read `private/*.json` from disk at request time (profile,
  // experience, AI knowledge). Next's tracer cannot follow those dynamic fs
  // reads, so bundle both config dirs into every function — otherwise Vercel
  // falls back to `private.example/` at runtime.
  outputFileTracingIncludes: {
    "/*": [
      "./private/**/*",
      "./private.example/**/*",
      "./data/**/*",
      "./data/.cache/**/*",
    ],
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "github.com" },
      { protocol: "https", hostname: "raw.githubusercontent.com" },
      { protocol: "https", hostname: "camo.githubusercontent.com" },
      { protocol: "https", hostname: "opengraph.githubassets.com" },
      { protocol: "https", hostname: "repository-images.githubusercontent.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  telemetry: false,
  silent: true,
});