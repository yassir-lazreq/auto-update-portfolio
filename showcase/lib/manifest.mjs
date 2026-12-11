/**
 * Manifest read/write.
 *
 * `data/showcase/manifest.json` is the single contract between this pipeline
 * and the Next.js app. It is version-controlled so every visual on the site is
 * diffable and traceable to a commit.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DATA_DIR, MANIFEST_PATH } from "./env.mjs";

export const SCHEMA_VERSION = 1;

export function emptyManifest(username) {
  return { schema_version: SCHEMA_VERSION, generated_at: null, username, repos: [] };
}

export function readManifest() {
  if (!existsSync(MANIFEST_PATH)) return null;
  try {
    const parsed = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
    if (!parsed || typeof parsed !== "object") return null;
    if (!Array.isArray(parsed.repos)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function indexByRepo(manifest) {
  const map = new Map();
  for (const entry of manifest?.repos ?? []) {
    if (entry?.repo) map.set(entry.repo, entry);
  }
  return map;
}

export function primaryAsset(entry) {
  if (!entry || !Array.isArray(entry.assets)) return null;
  return entry.assets.find((asset) => asset?.type === "primary") ?? null;
}

/** True when the stored capture still matches the repository state. */
export function isFresh(entry, { commitSha, readmeSha, pushedAt }) {
  if (!entry) return false;
  if (entry.status === "failed") return false;
  if (commitSha && entry.commit_sha !== commitSha) return false;
  if ((readmeSha ?? null) !== (entry.readme_sha ?? null)) return false;
  if (!commitSha && pushedAt && entry.pushed_at !== pushedAt) return false;
  if (entry.status === "cover_only") return true;
  const asset = primaryAsset(entry);
  return Boolean(asset?.url);
}

export function writeManifest(manifest) {
  mkdirSync(DATA_DIR, { recursive: true });
  const ordered = {
    schema_version: SCHEMA_VERSION,
    generated_at: manifest.generated_at,
    username: manifest.username,
    repos: [...manifest.repos].sort((a, b) => {
      const left = a.pushed_at ?? "";
      const right = b.pushed_at ?? "";
      return right.localeCompare(left);
    }),
  };
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(ordered, null, 2)}\n`, "utf8");
  return ordered;
}

export function countByStatus(manifest) {
  const counts = { screenshot: 0, readme_image: 0, cover_only: 0, failed: 0 };
  for (const entry of manifest?.repos ?? []) {
    if (entry.status in counts) counts[entry.status]++;
  }
  return counts;
}

export function manifestStats(manifest) {
  return {
    repos: manifest?.repos?.length ?? 0,
    ...countByStatus(manifest),
  };
}
