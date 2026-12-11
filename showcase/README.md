# Project showcase pipeline

Turns every public repository into an honest visual on `/projects` without
visiting a single repository by hand.

```
discover → fingerprint → classify → capture → manifest → commit
```

## What it does

For each public, non-fork, non-archived repository it produces exactly one
primary asset, in priority order:

| Priority | Method | Source |
| --- | --- | --- |
| 1 | `live_screenshot` | Real screenshot of a live demo URL (GitHub `homepage` first, then README links to known hosts) |
| 2 | `readme_image` | Best usable image mirrored from the README |
| 3 | `cover_only` | Nothing usable — the site renders its generated typographic cover |

Nothing is fabricated: every asset records `method`, `commit_sha`,
`source_sha` (README blob), `source_url`, dimensions and `fetched_at`.

## What it does *not* do

- No deployment, no Docker, no code execution.
- No private repositories (discovery filters `private`, `fork`, `archived`, empty).
- No source code is downloaded; only README text and images.
- No secrets in output.

## Commands

```bash
npm run showcase                 # full run
npm run showcase -- --repo NAME  # single repo
npm run showcase -- --limit 5    # first N repos (keeps the rest of the manifest)
npm run showcase -- --force      # ignore fingerprint cache
npm run showcase -- --no-screenshot
npm run showcase:dry             # print planned work, write nothing
```

## Output

- `data/showcase/manifest.json` — the contract read by the Next.js app.
- `public/showcase/<repo>-<commit>-<hash>.png` — captured/mirrored assets.

Both are committed, so every visual on the site is diffable and traceable to a
commit. Keys are content-addressed (commit + content hash), so an improved
capture always gets a new URL instead of being served stale from cache.
Assets are pruned when no longer referenced.

Screenshots are taken at **1280×720** — the same 16:9 ratio as the cards, so the
grid shows the composition exactly as captured. Before capture the page is
scrolled once to trigger lazy content, webfonts are awaited, and in-flight
images get a bounded chance to finish.

## Fingerprinting

`pushed_at` is the cheap gate: an unchanged value means the commit SHA and
README are unchanged, so the repository is skipped with **zero** API calls.
When it moves, the pipeline confirms with `commit_sha` + `readme_blob_sha`
before re-capturing.

## Safety

- SSRF guard on every outbound URL: http(s) only, DNS resolution checked,
  loopback / private / link-local / ULA ranges blocked, redirects re-validated.
- Downloads capped at 5 MB with a `content-type` allow-list (`png`, `jpeg`,
  `webp`); SVG and HTML are rejected.
- Badge/logo/tiny images are filtered before mirroring.
- Screenshot sanity gate: rejects blank pages, error screens, HTTP errors,
  login walls and suspiciously small captures. A rejected capture falls through
  to the next source instead of publishing a broken image.

## Automation

`.github/workflows/showcase.yml` runs weekly (and on demand), captures, then
commits `data/showcase` and `public/showcase` with the workflow token. The push
triggers the normal Vercel deployment, so no deploy hook is required.

Set the `SHOWCASE_GITHUB_TOKEN` repository secret to a read-only token so the
run can list every public repository of the account. Without it the workflow
falls back to `github.token`, which can only see this repository.

## Storage driver

`showcase/lib/storage.mjs` exposes `put()` and `prune()`. v1 ships a local
driver that writes into the repository. An R2/S3 driver can replace it without
touching capture logic — the manifest only stores URLs.
