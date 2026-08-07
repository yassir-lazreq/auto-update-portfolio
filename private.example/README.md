# private.example — configuration template

This folder is the **committed** template. Copy it to `private/` to configure the
site with your own data:

```bash
npm run private:init
```

`private/` is git-ignored, so your personal information never enters the public
repository. When `private/` does not exist (e.g. a fresh clone), the loader falls
back to this folder automatically and the site runs on these placeholder values.

## Files

| File              | Contents                                                                  |
|-------------------|---------------------------------------------------------------------------|
| `profile.json`    | Identity: name, monogram, job title, headline, short/long bio, location, country, city, timezone, availability badge, GitHub handle, birthday. `githubUsername` feeds every GitHub API call and link — keep it in sync. |
| `social.json`     | Profile links (GitHub, LinkedIn, X, Instagram, Discord, YouTube, Medium, Dev.to). All optional; unknown keys are auto-detected and exposed as extra links. |
| `contact.json`    | Email (recipient of the contact form behind `/api/contact`), phone, website, address. Optional except email. |
| `seo.json`        | SEO: site `title`/`titleTemplate` overrides, `keywords` (name/role/location phrases — no stuffing), meta `description`, `locale` (og:locale + `<html lang>`), `alternateLocales` (hreflang — only if translations exist at the same path), `canonicalUrl` (origin override), `twitterHandle` (defaults to the X link in social.json), `ogType`, optional `ogImage` filename (`images/`), `noindex` (staging). |
| `analytics.json`  | Vercel / Plausible / Umami / Google Analytics identifiers. Only *public* identifiers belong here — API secrets stay in `.env`. |
| `experience.json` | Work history: role, company, period, location, description, tech stack, links. |
| `education.json`  | Degrees and courses. |
| `projects.json`   | Optional manual curation (pin/hide/order/covers/descriptions/demos) applied as defaults — the admin dashboard wins on conflicts. |

## Binaries

| Path                  | Behaviour                                                        |
|-----------------------|-----------------------------------------------------------------|
| `private/resume.pdf`  | Served at `/api/resume`; the "Download résumé" button only renders when present. |
| `private/images/*`    | Images are auto-detected and served at `/api/assets/<name>` (e.g. `avatar`, `cover`, `logo`, `bg`). Also readable via `getImages()`. |
| `private/bio.md`      | Optional Markdown biography that overrides `profile.json → bio` when present. |

> **Secrets never belong here.** Tokens and keys (`GITHUB_TOKEN`, `OPENAI_API_KEY`,
> `RESEND_API_KEY`, `ADMIN_PASSWORD`, `SENTRY_DSN`, ...) stay in `.env` /
> `.env.local` — validated by `lib/env.ts`. Everything in this folder is intended
> to be public data, served through explicit `/api/...` endpoints only.
>
> JSON files are used instead of `.ts` so the loader can read them at runtime
> (fresh on every request — dev edits apply on reload), validate them with Zod,
> and gracefully fall back to this folder without any compile-time coupling.