import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { z } from "zod";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { materializeBundle } from "@/lib/config/bundle";
import {
  analyticsSchema,
  contactSchema,
  educationSchema,
  experienceSchema,
  overridesSchema,
  profileSchema,
  publicSiteSchema,
  seoSchema,
  socialSchema,
  type AnalyticsConfig,
  type ContactConfig,
  type EducationEntry,
  type ExperienceEntry,
  type NavItem,
  type OverridesConfig,
  type ProfileConfig,
  type PublicSite,
  type SeoConfig,
  type SocialConfig,
} from "@/lib/config/schemas";

/**
 * Central configuration loader — the ONLY module that may touch the private
 * folder. No page or component imports `private/*` directly; everything flows
 * through the helpers exported here (server-side only).
 *
 *   private/            ← live configuration (git-ignored, real data)
 *   private.example/    ← committed template with placeholder values
 *
 * Resolution rules:
 *   1. If the private/ folder exists it is the source of truth.
 *   2. A file missing from private/ silently falls back to the same file in
 *      private.example/, so a partially-filled private folder still works.
 *   3. Without private/ (a deployment built from Git, since the folder is
 *      git-ignored) the `PRIVATE_CONFIG_BUNDLE` environment variable is
 *      unpacked into a temp folder and used exactly like private/.
 *   4. If neither exists (fresh clone), private.example/ is used and the site
 *      runs on the placeholder identity.
 *   5. Files are read fresh on every call: in development, reloading a page
 *      picks up edits without a rebuild (config hot reload for free).
 *
 * Secrets (tokens, API keys, passwords) are NOT configuration — they stay in
 * the environment. This module only reads JSON data and binary assets.
 *
 * The location can be redirected with PRIVATE_CONFIG_DIR (relative paths are
 * resolved against the project root), which also keeps the loader testable.
 */

const PROJECT_ROOT = process.cwd();
/** Committed template folder used as the fallback when private/ is absent. */
export const EXAMPLE_DIR = path.join(PROJECT_ROOT, "private.example");
const CONFIG_DIR = resolveConfigDir();

/**
 * Rebuild the private folder from `PRIVATE_CONFIG_BUNDLE` — see
 * `lib/config/bundle.ts`. A deployment built from Git never contains `private/`
 * (it is git-ignored), which used to leave the site on the placeholder identity
 * with an empty project list.
 */
function resolveConfigDir(): string {
  const envDir = process.env.PRIVATE_CONFIG_DIR;
  if (envDir) return path.resolve(/* turbopackIgnore: true */ PROJECT_ROOT, envDir);
  if (existsSync(path.join(PROJECT_ROOT, "private"))) return path.join(PROJECT_ROOT, "private");

  const bundle = process.env.PRIVATE_CONFIG_BUNDLE;
  if (bundle) {
    const dir = materializeBundle(bundle);
    if (dir) return dir;
  }

  return EXAMPLE_DIR;
}

/** Public navigation structure — not personal data, kept in code. */
export const NAV_ITEMS: NavItem[] = [
  { label: "Projects", href: "/projects" },
  { label: "Stats", href: "/stats" },
  { label: "Experience", href: "/#experience" },
  { label: "Contact", href: "/#contact" },
];

export type ConfigSource = "private" | "example" | "default";

export type ConfigReportEntry = {
  file: string;
  source: ConfigSource;
  detail?: string;
};

/** Per-file load status, populated by loadJson/getters, readable for the dev report. */
const report = new Map<string, ConfigReportEntry>();

/** Absolute path of the active configuration directory. */
export function getConfigDir(): string {
  return CONFIG_DIR;
}

/** True when the loader resolved to the committed example folder. */
export function usingExample(): boolean {
  return CONFIG_DIR === EXAMPLE_DIR;
}

function readText(file: string): string | null {
  if (!existsSync(file)) return null;
  // Strip a UTF-8 BOM: JSON.parse rejects it, which would otherwise make a
  // perfectly good private file silently fall back to the example template.
  return readFileSync(file, "utf-8").replace(/^\uFEFF/, "");
}

type Outcome = { ok: true; value: unknown } | { ok: false; detail: string };

/** Parse JSON + validate against a schema. Never throws. */
function parseConfig(schema: z.ZodType, raw: string | null): Outcome {
  if (raw === null) return { ok: false, detail: "file not found" };
  let value: unknown;
  try {
    value = JSON.parse(raw) as unknown;
  } catch (error) {
    return {
      ok: false,
      detail: `not valid JSON — ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  const result = schema.safeParse(value);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");
    return { ok: false, detail: `validation failed:\n${issues}` };
  }
  return { ok: true, value: result.data };
}

/** Files that must resolve to a valid value — there is no sensible default. */
const CRITICAL = new Set(["profile.json", "contact.json"]);

/**
 * Load one JSON config with the private → example → default cascade.
 * Invalid files never hard-crash the site: the offending file is recorded in
 * the config report and the next candidate is used. Only a file that fails in
 * BOTH folders has no fallback: critical files throw a readable error naming
 * the problem; optional files return `defaultValue`.
 */
function loadJson<TOut>(name: string, schema: z.ZodType<TOut>, defaultValue: TOut): TOut {
  const privateFile = path.join(CONFIG_DIR, name);
  const exampleFile = path.join(EXAMPLE_DIR, name);

  const candidates: Array<{ file: string; source: ConfigSource }> = [];
  if (CONFIG_DIR !== EXAMPLE_DIR) candidates.push({ file: privateFile, source: "private" });
  candidates.push({ file: exampleFile, source: "example" });

  let firstProblem: string | null = null;

  for (const { file, source } of candidates) {
    const outcome = parseConfig(schema, readText(file));
    if (outcome.ok) {
      const detail = firstProblem ? `ignored: ${firstProblem.split("\n")[0]}` : undefined;
      report.set(name, { file, source, detail });
      return outcome.value as TOut;
    }
    if (!firstProblem) firstProblem = outcome.detail;
    report.set(name, { file, source, detail: outcome.detail });
  }

  const entry = report.get(name);
  const message =
    `[config] No usable configuration for "${name}".\n` +
    `Looked at:\n  - ${privateFile}\n  - ${exampleFile}\n` +
    (firstProblem ? `Problem seen:\n${firstProblem}\n` : "") +
    `Every candidate failed. Fix the file (or delete it) so the site can start.`;

  if (CRITICAL.has(name)) {
    throw new Error(message);
  }
  console.error(message);
  report.set(name, { file: "", source: "default", detail: firstProblem ?? entry?.detail });
  return defaultValue;
}

// ── Defaults (used only when a file resolves nowhere and is non-critical) ──

const DEFAULT_PROFILE: ProfileConfig = {
  name: "John Doe",
  title: "Software Engineer",
  headline: "I build things for the web.",
  shortBio: "Software engineer building for the web.",
  bio: ["Software engineer building for the web."],
  location: "Earth",
  githubUsername: "johndoe",
};

const DEFAULT_CONTACT: ContactConfig = { email: "hello@example.com" };

const DEFAULT_SEO: SeoConfig = {
  keywords: [],
  ogType: "website",
  locale: "en_US",
  alternateLocales: [],
  noindex: false,
};

const DEFAULT_OVERRIDES: OverridesConfig = {
  featured: [],
  hidden: [],
  pinned: [],
  visible: [],
  order: [],
  covers: {},
  descriptions: {},
  demos: {},
  showForks: null,
  threshold: null,
};

// ── Public helpers ─────────────────────────────────────────────────────────

function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

/** Markdown biography override: if `<confdir>/bio.md` exists it replaces profile.bio. */
function applyBioMarkdown(profile: ProfileConfig): ProfileConfig {
  const file = findBinaryAsset("bio.md");
  if (!file) return profile;
  const bio = paragraphs(readText(file) ?? "");
  if (bio.length === 0) return profile;
  report.set("bio.md", { file, source: file.startsWith(CONFIG_DIR) ? "private" : "example" });
  return { ...profile, bio };
}

/**
 * Apply the English overrides (when present) to a profile. The default locale
 * is the language of the base fields, so only `en` needs a translation block.
 */
function localizeProfile(profile: ProfileConfig, locale: Locale): ProfileConfig {
  if (locale !== "en") return profile;
  const tr = profile.translations?.en;
  if (!tr) return profile;
  return {
    ...profile,
    ...(tr.title ? { title: tr.title } : {}),
    ...(tr.headline ? { headline: tr.headline } : {}),
    ...(tr.shortBio ? { shortBio: tr.shortBio } : {}),
    ...(tr.bio ? { bio: tr.bio } : {}),
    ...(tr.availability ? { availability: tr.availability } : {}),
  };
}

/** `private/profile.json` (with the optional `bio.md` markdown override). */
export function getProfile(locale: Locale = DEFAULT_LOCALE): ProfileConfig {
  const base = applyBioMarkdown(loadJson("profile.json", profileSchema, DEFAULT_PROFILE));
  return localizeProfile(base, locale);
}

/** `private/social.json` — known platforms plus any extra keys you add. */
export function getSocials(): SocialConfig {
  return loadJson("social.json", socialSchema, {});
}

/** `private/contact.json` — email is the contact-form recipient. */
export function getContact(): ContactConfig {
  return loadJson("contact.json", contactSchema, DEFAULT_CONTACT);
}

/** `private/seo.json` — keywords, description and OpenGraph overrides. */
export function getSEO(): SeoConfig {
  return loadJson("seo.json", seoSchema, DEFAULT_SEO);
}

/**
 * Twitter/X handle with the leading "@": seo.json when set, otherwise parsed
 * from the social.json twitter URL. Feeds twitter:site / twitter:creator.
 */
export function getTwitterHandle(): string | undefined {
  const seo = getSEO();
  if (seo.twitterHandle) {
    return seo.twitterHandle.startsWith("@") ? seo.twitterHandle : `@${seo.twitterHandle}`;
  }
  const url = getSocials().twitter;
  if (!url) return undefined;
  try {
    const handle = new URL(url).pathname.split("/").filter(Boolean).at(0);
    return handle ? `@${handle}` : undefined;
  } catch {
    return undefined;
  }
}

/** `private/analytics.json` — provider identifiers (no secrets live here). */
export function getAnalytics(): AnalyticsConfig {
  return loadJson("analytics.json", analyticsSchema, {});
}

/** `private/experience.json`. */
export function getExperience(locale: Locale = DEFAULT_LOCALE): ExperienceEntry[] {
  const entries = loadJson("experience.json", experienceSchema, []);
  if (locale !== "en") return entries;
  return entries.map((entry) => {
    const tr = entry.translations?.en;
    if (!tr) return entry;
    return {
      ...entry,
      ...(tr.role ? { role: tr.role } : {}),
      ...(tr.description ? { description: tr.description } : {}),
    };
  });
}

/** `private/education.json`. */
export function getEducation(locale: Locale = DEFAULT_LOCALE): EducationEntry[] {
  const entries = loadJson("education.json", educationSchema, []);
  if (locale !== "en") return entries;
  return entries.map((entry) => {
    const tr = entry.translations?.en;
    if (!tr) return entry;
    return {
      ...entry,
      ...(tr.degree ? { degree: tr.degree } : {}),
      ...(tr.description ? { description: tr.description } : {}),
    };
  });
}

/** `private/projects.json` — manual curation, merged below the admin overrides. */
export function getProjectOverrides(): OverridesConfig {
  return loadJson("projects.json", overridesSchema, DEFAULT_OVERRIDES);
}

function findBinaryAsset(relative: string): string | null {
  const privatePath = path.join(CONFIG_DIR, relative);
  if (CONFIG_DIR !== EXAMPLE_DIR && existsSync(privatePath)) return privatePath;
  const examplePath = path.join(EXAMPLE_DIR, relative);
  if (existsSync(examplePath)) return examplePath;
  return null;
}

/** Resume detection: `private/resume.pdf` (or its example twin), if any. */
export function getResumeFile(): string | null {
  return findBinaryAsset("resume.pdf");
}

/** Public resume info: whether one exists and the URL to serve it. */
export function getResume(): { exists: boolean; url: string | null } {
  return getResumeFile() ? { exists: true, url: "/api/resume" } : { exists: false, url: null };
}

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|avif|gif|svg|ico)$/i;

/**
 * Images in `<confdir>/images/` (stem → public URL), e.g. { avatar: "/api/assets/avatar" }.
 * Files in private/ win over private.example/ with the same stem.
 */
export function getImages(): Record<string, string> {
  const dirs = CONFIG_DIR === EXAMPLE_DIR ? [EXAMPLE_DIR] : [CONFIG_DIR, EXAMPLE_DIR];
  const seen = new Map<string, string>();
  for (const dir of dirs) {
    const imagesDir = path.join(dir, "images");
    if (!existsSync(imagesDir)) continue;
    for (const entry of readdirSync(imagesDir)) {
      if (!IMAGE_EXTENSIONS.test(entry)) continue;
      const stem = path.basename(entry).replace(/\.[^.]+$/, "");
      if (stem && !seen.has(stem)) seen.set(stem, `/api/assets/${encodeURIComponent(stem)}`);
    }
  }
  return Object.fromEntries(seen);
}

/** The avatar URL when a private `images/avatar.*` file exists, else null. */
export function getAvatarUrl(): string | null {
  return getImages().avatar ?? null;
}

/** GitHub profile photo, e.g. https://github.com/yassir-lazreq.png. */
function githubAvatar(username: string): string {
  return `https://github.com/${username}.png`;
}

/** Absolute path of the images folder in the active config directory. */
export function getImagesDir(): string {
  return path.join(CONFIG_DIR, "images");
}

/** `NEXT_PUBLIC_SITE_URL` (sitemap, RSS, OG images, JSON-LD). */
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** How often cached GitHub data is refreshed (seconds). */
export const revalidateSeconds = Number(process.env.REVALIDATE_SECONDS ?? 3600);

/** Show forked repositories unless scoring/overrides decide otherwise. */
export const showForks = process.env.SHOW_FORKS === "true";

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 4)
    .toUpperCase();
}

/**
 * The serializable site payload consumed by client components (SiteProvider).
 * Server components should prefer the granular helpers above.
 */
export function getPublicSite(locale: Locale = DEFAULT_LOCALE): PublicSite {
  logConfigReport();
  const profile = getProfile(locale);
  const socials = getSocials();
  const contact = getContact();
  const resume = getResume();
  const avatar = getAvatarUrl() ?? githubAvatar(profile.githubUsername);
  return publicSiteSchema.parse({
    name: profile.name,
    monogram: profile.monogram ?? initialsOf(profile.name),
    title: profile.title,
    shortBio: profile.shortBio,
    headline: profile.headline,
    availability: profile.availability ?? null,
    location: profile.location,
    email: contact.email,
    githubUsername: profile.githubUsername,
    linkedin: socials.linkedin ?? null,
    twitter: socials.twitter ?? null,
    resumeUrl: resume.exists ? resume.url : null,
    avatar,
    nav: NAV_ITEMS,
  });
}

// ── Validation report (development DX) ─────────────────────────────────────

let reportLogged = false;

/** Per-file report of where each configuration value came from. */
export function getConfigReport(): ConfigReportEntry[] {
  getProfile();
  getSocials();
  getContact();
  getSEO();
  getAnalytics();
  getExperience();
  getEducation();
  getProjectOverrides();
  getResume();
  getImages();
  return [...report.entries()].map(([, entry]) => ({ ...entry }));
}

/** Logs the config report once per process (development only). */
export function logConfigReport(): void {
  if (reportLogged || process.env.NODE_ENV === "production") return;
  reportLogged = true;
  console.info(`[config] configuration directory: ${CONFIG_DIR}`);
  for (const entry of getConfigReport()) {
    const mark = entry.source === "private" ? "✓" : entry.source === "example" ? "~" : "!";
    const detail = entry.detail ? ` — ${entry.detail.split("\n")[0]}` : "";
    console.info(`[config]   ${mark} ${entry.file.padEnd(22)} ${entry.source}${detail}`);
  }
}