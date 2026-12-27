# Portfolio — Yassir Lazreq

## Overview

GitHub sync with ETag caching, HMAC-verified webhooks, an A–F repository scoring engine, an admin dashboard for pinning/overrides, and project pages with README rendering.

A self-updating developer portfolio that reads live data from your GitHub profile.
Every repository is scored automatically, so your projects section curates itself —
no manual upkeep required.

Built with **Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Framer Motion ·
shadcn-style UI · GitHub GraphQL/REST**.

## Features

- **Smart GitHub sync** (`lib/sync.ts`) — per-repository snapshots cached on disk.
  The repo list is validated with ETag/If-None-Match conditional requests
  (REST mode); individual repos are only refetched when `pushedAt` changed or
  after 24h. A full build costs ~0 API calls between pushes.
- **Real-time updates via webhook** (`/api/webhooks/github`) — GitHub sends
  push/release/repository events, the endpoint verifies them with
  HMAC-SHA256 (`WEBHOOK_SECRET`), invalidates exactly the affected repo and
  revalidates the page caches. A 6-hour cron revalidation is kept as a safety net.
- **Scoring engine + quality report** — each repo is scored by documentation,
  activity, stars, topics, license, commits and releases (`config/scoring.ts`)
  and graded A–F. Project pages show a quality report card with per-factor
  breakdown and README documentation signals (badges, CI, tests).
- **Admin dashboard** (`/admin`) — pin, feature, hide, reorder, custom descriptions,
  demo links and covers. Overrides are saved locally and optionally committed back to
  your GitHub repository.
- **Pages**: landing (hero terminal, about, skills, experience, contact), `/projects`
  (search/filter/sort), `/projects/[slug]` (README viewer, charts, quality report,
  contributors, releases), `/stats` (profile, contribution graph, activity feed,
  language shares).
- **SEO & performance**: static prerendering (ISR), sitemap, RSS feed, robots,
  manifest, OpenGraph images per project, full security headers with CSP, dark mode,
  reduced-motion support, lazy-loaded command palette, prioritized hero images.
- **Resilience**: branded 404, route-level and global error boundaries wired to
  Sentry, `/api/health` liveness endpoint for uptime monitors.

## Getting started

Requires Node 24 (pinned in `package.json` `engines`; Vercel builds with it).

```bash
npm install
npm run dev
```

Create a `.env.local` from `.env.example`. Minimum to run:

```env
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### GitHub token (strongly recommended)

Without a token the site falls back to the unauthenticated REST API, which is limited
to **60 requests/hour** — not enough for a full build with per-repo details, and the
contribution graph is hidden. Create a fine-grained token with read-only access to
your public repositories and set:

```env
GITHUB_TOKEN=github_pat_...
```

With a token you also get commit counts and README detection (both feed the scoring
engine) and the contribution calendar.

## Personal content (private/)

All personal content lives outside the source tree, in a **git-ignored `private/`**
folder. The committed `private.example/` folder is the template — the loader falls
back to it automatically, so anyone can clone and run the project immediately.

```bash
npm run private:init   # copies private.example/ -> private/ (never overwrites)
```

Then edit the JSON files in `private/`:

```
private/
├── profile.json     name, title, bio, location, country, timezone, monogram
├── social.json      GitHub, LinkedIn, Twitter/X, Instagram, YouTube, ... any key
├── contact.json     email (contact-form recipient), phone, website
├── experience.json  roles -> Experience section
├── education.json   degrees -> Education section
├── projects.json    optional manual curation (merged UNDER admin overrides)
├── seo.json         keywords, description, locale, twitter handle, OG overrides
├── analytics.json   Vercel/Plausible/Umami/gtag provider flags
├── bio.md           optional Markdown bio (replaces profile.bio)
├── resume.pdf       optional — served at /api/resume; button hidden when absent
└── images/          avatar, covers, socials — auto-detected as /api/assets/<stem>
```

Every file is validated with Zod (`lib/config/schemas.ts`) and loaded through the
central `lib/config/` loader. Server components use `getProfile()`,
`getSocials()`, `getContact()`, ..., `getResume()`; client components receive only
the minimal `getPublicSite()` payload via `SiteProvider`. Nothing else touches
`private/` directly.

- Invalid files never crash the app: the file is skipped, the next candidate
  (`private.example/` or a default) is used, and the problem is surfaced in the
  development validation report (`[config]` lines at boot).
- `profile.json` and `contact.json` are critical — with no valid candidate the
  site refuses to start with a readable error instead of a cryptic stack trace.
- **Secrets never belong in `private/`.** Keep GitHub/OpenAI/Resend/admin tokens
  in `.env` only.
- Only the resume and the detected `images/` are exposed over HTTP (strict
  allow-list, no traversal). Everything else in `private/` is never served.
- `PRIVATE_CONFIG_DIR=/path` redirects the loader (absolute or project-relative),
  e.g. `PRIVATE_CONFIG_DIR=private.example` previews the template. When unset,
  `private/` wins if present, else `private.example/`.
- Dev hot reload: files are re-read per request, so edits apply on reload. At
  build time pages are statically prerendered with whatever config exists on the
  build machine.

## Testing

```bash
npm test          # run once (Vitest)
npm run test:watch
npm run test:coverage   # 90%+ statement coverage on lib/
```

Tests cover the webhook signature verification, rate limiting, repo scoring, env
validation and the GitHub client. CI (`ci.yml`) runs typecheck, lint, tests and a
production build on every push/PR.

## Security

- **Content-Security-Policy** is served on every response. Note the deliberate
  `'unsafe-inline'` for scripts: Next.js nonces require dynamic rendering, which
  would destroy the static-prerendering architecture (all pages are built at build
  time, when no request nonce exists). The policy still blocks external script
  origins, framing, object/plugin loading and mixed content.
- **Rate limiting** (`lib/rate-limit.ts`): per-IP sliding windows on every API route
  (`/api/admin` 20/min, `/api/contact` 5/min, views 10/min, revalidate 10/min,
  webhook 60/min). Over-limit requests get `429` + `Retry-After`. The limiter runs
  before authentication, so brute-force attempts are throttled blindly.
- **Timing-safe auth** — admin password is compared with `crypto.timingSafeEqual`.
- **Env validation** (`lib/env.ts`) — a zod schema validates all environment
  variables at boot; invalid *set* values fail fast in production instead of
  crashing at runtime with a confusing error.

## Observability

- **Sentry** is wired in (client/server/edge) but fully inactive unless
  `SENTRY_DSN` is set — see `.env.example`. With a DSN you also get error
  boundaries (`app/error.tsx`, `app/global-error.tsx`) reporting automatically.
- **`GET /api/health`** returns `{ ok, ts, uptime }` for load balancers and uptime
  monitors. Deliberately exempt from rate limiting.

## Scoring

`config/scoring.ts` defines weights, the visibility threshold and ignore patterns.
Default threshold is `0` — everything not explicitly hidden is shown, sorted by score;
use the admin dashboard to curate, or raise `threshold` to filter low-signal repos.
Repos are hidden automatically when their name matches an ignore pattern, when they
are forks or archived (configurable), and — with a token — when they have zero commits.

## Admin dashboard

1. Set `ADMIN_PASSWORD` in your environment.
2. Open `/admin` and sign in with that password.
3. Changes are saved to `data/overrides.json`.
4. To persist changes in git automatically, set `GITHUB_REPO` (e.g.
   `yassir-lazreq/portfolio`) and `GITHUB_TOKEN` with contents write access. The
   dashboard then commits `data/overrides.json` for you, so redeploys pick it up.

## Deployment (Vercel)

1. Push the repo to GitHub and import it in Vercel.
2. Set the environment variables from `.env.example` in the project settings:
   - Required: `NEXT_PUBLIC_SITE_URL`, `REVALIDATE_SECRET`, `WEBHOOK_SECRET`
   - Strongly recommended: `GITHUB_TOKEN`
   - Optional: `ADMIN_PASSWORD`, `GITHUB_REPO`, `GITHUB_BRANCH`, `RESEND_API_KEY`,
     `OPENAI_API_KEY`, `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `SENTRY_DSN`,
     `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`
3. Deploy. The included workflow (`.github/workflows/revalidate.yml`) calls
   `/api/revalidate` every 6 hours as a safety net.

`private/` is git-ignored, so a build from Git never sees it. To keep those
deployments on your real profile, `npm run deploy` packs the folder into the
encrypted `PRIVATE_CONFIG_BUNDLE` environment variable; the app unpacks it into
a temp directory at startup and uses it exactly like `private/`. Text files are
stored as strings, binaries (images, resume) as base64. Anything above Vercel's
64 KB environment-variable limit does not fit — keep large media in
`private/images/` minimal, or build locally where `private/` exists
(`npm run build && npm start`) or point `PRIVATE_CONFIG_DIR` at your real data.

Run `npm run deploy` after editing `private/` so the bundle is refreshed;
Git-triggered deployments then render the same site the local build does.

### Deploying to Vercel without the CLI

If `vercel login`/`vercel link` fail during the team-selection prompt (a known
bug with "Northstar" accounts), deploy through the REST API instead — this
uploads the working directory (including the git-ignored `private/`), refreshes
`PRIVATE_CONFIG_BUNDLE`, and runs the build with real data. Note: this account
type requires a team scope for API calls, so the script reuses your existing
team or creates a free Hobby one on the first run (no cost). If the token cannot
see the team (`Not authorized: Trying to access resource under scope`), create
a new token while the team is selected as the current scope, or pin the scope
explicitly with `--team <team-id>` / `VERCEL_TEAM_ID`.

1. Create a token at <https://vercel.com/account/tokens> **with the team
   selected in the scope picker** — a personal-scope token cannot deploy into a
   team project.
2. Set it for the command: `$env:VERCEL_TOKEN = "<token>"` (session-only).
3. Set your production env vars in the dashboard (project settings) or via
   `npm run deploy -- --env KEY=VALUE` (stored encrypted).
4. Preview what will be uploaded: `npm run deploy -- --dry-run`
5. Ship: `npm run deploy` (add `--team <id|slug>` if scope resolution is flaky)

The project is created automatically on the first run (`portfolio-yassir`).

### Setting up the webhook (real-time sync)

1. Generate a long random secret and set it as `WEBHOOK_SECRET` (also in Vercel).
2. GitHub → your repository → Settings → Webhooks → **Add webhook**:
   - Payload URL: `https://<your-site>/api/webhooks/github`
   - Content type: `application/json`
   - Secret: the same `WEBHOOK_SECRET` value
   - Events: *push*, *releases*, *repository*, and from "Let me select individual
     events": *create*, *delete*, *public*
3. Save — GitHub sends a `ping` event and the endpoint returns `200`.

After that, pushes and releases invalidate only the affected repository, so the
site updates in seconds without touching the GitHub API on rebuilds.

### Automatic repository topics

GitHub topics are repository metadata (not files), so they are written through
the GitHub API — no commit or push needed. The deterministic inference rules live
in `showcase/lib/topics.mjs`: language/framework detection, dependency manifests
(`package.json`, `requirements.txt`, `pyproject.toml`, `composer.json`), README
keywords, and a small source-code fallback for README-less course repos. Existing
topics are never removed; inferred ones are only appended, up to GitHub's 20-topic
limit.

```bash
npm run topics:plan   # dry-run: show topics that would be added to untagged repos
npm run topics:sync   # apply them to GitHub (reuses git credential if needed)
npm run topics:plan -- --repo SmartLogi_SDMS_FastAPI --all   # enrich one repo too
```

Locally the scripts use `TOPICS_TOKEN` when set, otherwise the token from
`git credential fill`. For the scheduled automation, add a `TOPICS_TOKEN`
repository secret with administration write access (fine-grained:
**Administration: read & write** + **Contents: read**; classic: `repo` scope).
`.github/workflows/sync-topics.yml` runs daily, fills only repos with zero
topics, and revalidates the portfolio afterwards. Without the secret it runs in
dry-run plan mode.

## Project structure

```
app/            routes, API routes, metadata files (sitemap, feed, OG images)
components/     UI primitives, layout, sections, project components
config/         scoring weights, thresholds, ignore patterns
content/        static content (skills icon-component data only)
data/           overrides.json (admin) and .cache (GitHub response cache)
lib/config/     private data loader: Zod validation + fallback + helpers
private/        personal data — git-ignored, never committed
private.example/  committed template the loader falls back to
```

## Migration notes (personal data)

Files that previously held personal data and were migrated to `private/`:

- `config/site.ts` → **deleted**; its values now come from `lib/config`
  (`profile.json`, `social.json`, `contact.json`, `seo.json`, `analytics.json`).
- `content/experience.ts` → `private/experience.json` (deleted).
- `content/education.ts` → `private/education.json` (deleted).
- `.env.example` personal block (`EMAIL`, `LINKEDIN`, `TWITTER`,
  `GITHUB_USERNAME`, `RESUME_URL`) → removed; replace with `PRIVATE_CONFIG_DIR`
  if you need to point elsewhere.
- `lib/projects.ts` now merges `private/projects.json` (manual curation) under
  the admin `data/overrides.json`.
- Components moved from `@/config/site` / `@/content/experience` to
  `getProfile()`, `getPublicSite()` (`useSite()` on the client), etc.

Remaining intentionally-public content: `content/skills.ts` (icon/tech data, not
PII), `config/scoring.ts`, and the GitHub repo names shown in the Projects
section (fetched from the live GitHub API). Test fixtures still use the owner's
username/domain (`webhook.test.ts`, `env.test.ts`) — logic-only, not shipped.

## Notes

- GitHub responses are cached in `data/.cache` (per-key TTLs: repo list 1h,
  unchanged repo details up to 24h, og:image 7d). Git-ignored.
- Network layer (`lib/github.ts`) retries transient failures with exponential
  backoff; the sync layer (`lib/sync.ts`) never refetches unchanged repos.
- AI summaries (`lib/ai.ts`) use an OpenAI-compatible endpoint when
  `OPENAI_API_KEY` is set, and gracefully fall back to README excerpts.
- View counters persist only when Vercel KV credentials are configured.
- CI (`ci.yml`) runs typecheck, lint, tests and a production build on every push/PR.
