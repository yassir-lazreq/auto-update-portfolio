# Portfolio — Yassir Lazreq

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
- **SEO & performance**: static prerendering, sitemap, RSS feed, robots, manifest,
  OpenGraph images per project, security headers (CSP planned), dark mode,
  reduced-motion support.

## Getting started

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
2. Set the environment variables from `.env.example` in the project settings
   (`GITHUB_TOKEN`, `NEXT_PUBLIC_SITE_URL`, `ADMIN_PASSWORD`, `REVALIDATE_SECRET`,
   `WEBHOOK_SECRET`, `GITHUB_REPO`, optional: `RESEND_API_KEY`, `OPENAI_API_KEY`,
   KV credentials).
3. Deploy. The included workflow (`.github/workflows/revalidate.yml`) calls
   `/api/revalidate` every 6 hours as a safety net.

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

## Project structure

```
app/            routes, API routes, metadata files (sitemap, feed, OG images)
components/     UI primitives, layout, sections, project components
config/         site + scoring configuration
content/        static content (skills, experience, education)
data/           overrides.json (admin) and .cache (GitHub response cache)
lib/            github client (network), sync (caching), scoring, projects, ...
```

## Notes

- GitHub responses are cached in `data/.cache` (per-key TTLs: repo list 1h,
  unchanged repo details up to 24h, og:image 7d). Git-ignored.
- Network layer (`lib/github.ts`) retries transient failures with exponential
  backoff; the sync layer (`lib/sync.ts`) never refetches unchanged repos.
- AI summaries (`lib/ai.ts`) use an OpenAI-compatible endpoint when
  `OPENAI_API_KEY` is set, and gracefully fall back to README excerpts.
- View counters persist only when Vercel KV credentials are configured.
- CI (`ci.yml`) runs typecheck, lint and a build on every push/PR.
