import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Reader for `data/showcase/manifest.json`, produced by `showcase/run.mjs`.
 *
 * The manifest is optional. When it is missing (fresh clone, pipeline never
 * run) every lookup returns null and the site falls back to its previous
 * behaviour — generated gradient covers and homepage links.
 */

export const SHOWCASE_MANIFEST_PATH = path.join(
  process.cwd(),
  "data",
  "showcase",
  "manifest.json"
);

export type ShowcaseStatus = "screenshot" | "readme_image" | "cover_only" | "failed";

export type ShowcaseMethod = "live_screenshot" | "readme_image" | "generated_cover";

export type ShowcaseAsset = {
  type: "primary";
  method: ShowcaseMethod;
  url: string | null;
  source_url: string | null;
  commit_sha: string | null;
  source_sha?: string | null;
  content_type: string;
  width: number | null;
  height: number | null;
  bytes?: number;
  fetched_at: string;
};

export type ShowcaseEntry = {
  repo: string;
  owner?: string;
  url?: string;
  type: string;
  classification?: string | null;
  status: ShowcaseStatus;
  commit_sha: string | null;
  readme_sha: string | null;
  pushed_at: string | null;
  demo_url: string | null;
  demo_source?: string | null;
  generated_at: string;
  assets: ShowcaseAsset[];
  failure_reason: string | null;
  /** Set when a capture could not be refreshed (e.g. a sleeping demo); forces a retry. */
  stale?: boolean;
};

export type ShowcaseManifest = {
  schema_version: number;
  generated_at: string | null;
  username: string;
  repos: ShowcaseEntry[];
};

let cached: ShowcaseManifest | null | undefined;

export function getShowcaseManifest(): ShowcaseManifest | null {
  if (cached !== undefined) return cached;
  try {
    if (!existsSync(SHOWCASE_MANIFEST_PATH)) {
      cached = null;
      return cached;
    }
    const parsed = JSON.parse(readFileSync(SHOWCASE_MANIFEST_PATH, "utf8")) as ShowcaseManifest;
    if (!parsed || !Array.isArray(parsed.repos)) {
      cached = null;
      return cached;
    }
    cached = parsed;
    return cached;
  } catch {
    cached = null;
    return cached;
  }
}

let index: Map<string, ShowcaseEntry> | null = null;

export function getShowcaseEntry(repoName: string): ShowcaseEntry | null {
  if (!index) {
    index = new Map();
    for (const entry of getShowcaseManifest()?.repos ?? []) {
      if (entry?.repo) index.set(entry.repo, entry);
    }
  }
  return index.get(repoName) ?? null;
}

export function getShowcasePrimaryUrl(entry: ShowcaseEntry | null): string | null {
  if (!entry) return null;
  const asset = entry.assets?.find((item) => item.type === "primary");
  return asset?.url ?? null;
}

/** Compact, serialisable view attached to each Project. */
export type ProjectShowcase = {
  status: ShowcaseStatus;
  method: ShowcaseMethod | null;
  imageUrl: string | null;
  demoUrl: string | null;
  commitSha: string | null;
  generatedAt: string;
  failureReason: string | null;
};

export function toProjectShowcase(entry: ShowcaseEntry | null): ProjectShowcase | null {
  if (!entry) return null;
  const asset = entry.assets?.find((item) => item.type === "primary") ?? null;
  return {
    status: entry.status,
    method: asset?.method ?? (entry.status === "cover_only" ? "generated_cover" : null),
    imageUrl: asset?.url ?? null,
    demoUrl: entry.demo_url ?? null,
    commitSha: entry.commit_sha ?? null,
    generatedAt: entry.generated_at,
    failureReason: entry.failure_reason ?? null,
  };
}
