# Project showcase pipeline

Turns every public repository into an honest visual on `/projects` without
visiting a single repository by hand.

```
discover → fingerprint → classify → capture → manifest → commit
         ↳ deploy → suitability check → Space → smoke test → ledger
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

- No code execution: repository code is never run locally.
- No private repositories (discovery filters `private`, `fork`, `archived`, empty).
- No secrets in output.

## Commands

```bash
npm run showcase                 # full run
npm run showcase -- --repo NAME  # single repo
npm run showcase -- --limit 5    # first N repos (keeps the rest of the manifest)
npm run showcase -- --force      # ignore fingerprint cache
npm run showcase -- --no-screenshot
npm run showcase -- --allow-shrink   # accept a genuine drop in repository count
npm run showcase:dry             # print planned work, write nothing
```

## Automatic deployment (Hugging Face Spaces)

A second pass inspects the repositories that could contain a Python app and
deploys the ones that pass every check. It runs before capture, so a Space that
comes up is screenshotted and linked in the same run.

```
discover → suitability check → package → push → build → smoke test → ledger
```

### What gets deployed

| Check | Rule |
| --- | --- |
| Language | Python sources, not notebook-only |
| Framework | Gradio, Streamlit, FastAPI, Flask (Dash is detected but unsupported) |
| Entry point | A file that actually calls `st.`, `.launch()`, `FastAPI(`, `Flask(` |
| Dependencies | `requirements.txt` or `pyproject.toml` with resolvable dependencies |
| Size | ≤ 250 MB repository, ≤ 100 MB per file |
| Secrets | Refuses `.env`, private keys, `credentials.json`, `secrets.json` … |
| Configuration | Refuses apps that read unset environment variables |
| History | A `LICENSE` is warned about, not required |

Every decision is written to `data/showcase/deployments.json` with the blocker
codes, so a skipped repository explains itself.

### Free tier

Hugging Face's **free** plan only covers **Gradio** Spaces on the ZeroGPU
allowance, and only **two** of them. Docker Spaces — which Streamlit, FastAPI and
Flask need — require a **PRO** plan.

The deployer reads the account plan from the token and behaves accordingly:

- free + Gradio → deploy, up to 2 Spaces
- free + Streamlit/FastAPI/Flask → recorded as `paid_plan_required`, never attempted
- PRO → Docker Spaces allowed; up to 10 ZeroGPU Spaces

Streamlit Community Cloud is free for Streamlit apps, but it has no deployment
API, so it cannot be automated here.

### Commands

```bash
npm run showcase:deploy                # deploy up to --max new Spaces (default 2)
npm run showcase:deploy -- --dry-run   # analyse only, never create or upload
npm run showcase:deploy -- --repo NAME # one repository
npm run showcase:deploy -- --max 1     # cap new deployments this run
npm run showcase:deploy -- --no-wait   # record `building` and verify next run
npm run showcase:deploy -- --private   # private Space (PRO only, never linked)
npm run showcase:deploy -- --force     # re-inspect and re-check every repository
```

Without `HF_TOKEN` the deployer prints the same analysis and changes nothing.

### Statuses

| Status | Meaning |
| --- | --- |
| `published` | Running, public, smoke test passed — used as the demo URL |
| `running` | Running but private; not linked |
| `building` | Build still in progress; next run resumes verification |
| `blocked` | Failed a check; `blockers[]` says which |
| `failed` | Build or runtime error, or the smoke test failed |

Only `published` deployments become `demo_url` values in the manifest, and only
after a real HTTP request confirms the app serves HTML rather than an error page.

### Safety

- Public repositories only; forks, archived and empty repositories are filtered.
- Secrets, private keys and `.env*` (except `.env.example`) are never uploaded.
- Uploads with Git LFS pointers are skipped rather than pushed as broken files.
- The pipeline never runs repository code; the build happens on Hugging Face.
- A Space is created once and updated in place — no duplicate Spaces per commit.
- Per-run cap (`--max`) and the ZeroGPU budget prevent runaway deployment.
- A failed build is not retried for the same commit unless `--force` is used.

## Automation

`.github/workflows/showcase.yml` runs daily (and on demand): deploys eligible
Spaces, captures visuals, then commits `data/showcase` and `public/showcase` with
the workflow token. The push triggers the normal Vercel deployment, so no deploy
hook is required. That deployment has no `private/` folder (it is git-ignored),
so it relies on the `PRIVATE_CONFIG_BUNDLE` environment variable that
`npm run deploy` publishes — otherwise it would replace production with the
placeholder identity and an empty project list.

Repository secrets:

- `SHOWCASE_GITHUB_TOKEN` — read-only token so discovery can list every public
  repository. Without it the workflow falls back to `github.token`, which can
  only see this repository.
- `HF_TOKEN` — write token for Hugging Face. Without it the deploy step runs in
  plan mode and the workflow still captures visuals.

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

## Storage driver

`showcase/lib/storage.mjs` exposes `put()` and `prune()`. v1 ships a local
driver that writes into the repository. An R2/S3 driver can replace it without
touching capture logic — the manifest only stores URLs.
