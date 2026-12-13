/**
 * Asset storage.
 *
 * v1 writes assets into `public/showcase/` and the manifest into
 * `data/showcase/manifest.json`, so a GitHub Actions run can commit both with
 * the workflow's built-in token — no extra bucket, no extra secret.
 *
 * The interface is intentionally tiny (`put`, `prune`) so an R2 driver can be
 * dropped in later without touching the capture logic.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PUBLIC_DIR } from "./env.mjs";

export function slugifyRepo(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function assetKey(repoName, commitSha, extension, contentHash = null) {
  const slug = slugifyRepo(repoName);
  const sha = commitSha ? commitSha.slice(0, 8) : Date.now().toString(36);
  const suffix = contentHash ? `-${contentHash.slice(0, 6)}` : "";
  return `${slug}-${sha}${suffix}.${extension}`;
}

export class LocalStorage {
  constructor(directory = PUBLIC_DIR, { dryRun = false } = {}) {
    this.directory = directory;
    this.dryRun = dryRun;
    this.urls = new Set();
  }

  async init() {
    if (this.dryRun) return;
    mkdirSync(this.directory, { recursive: true });
  }

  /** Persist a buffer and return its public URL path. */
  async put(key, buffer) {
    const url = `/showcase/${key}`;
    this.urls.add(url);
    // A dry run reports the asset it would write without leaving a file behind
    // (which used to strand unreferenced images in public/showcase).
    if (this.dryRun) return { url, key, bytes: buffer.byteLength };
    writeFileSync(path.join(this.directory, key), buffer);
    return { url, key, bytes: buffer.byteLength };
  }

  /**
   * Delete assets from previous runs that the new manifest no longer uses.
   * Keeps the repository from growing every week.
   */
  async prune(referencedUrls) {
    if (!existsSync(this.directory)) return { removed: 0 };
    const keep = new Set(
      [...referencedUrls].map((url) => path.basename(url.split("?")[0]))
    );
    let removed = 0;
    for (const file of readdirSync(this.directory)) {
      if (keep.has(file)) continue;
      try {
        rmSync(path.join(this.directory, file), { force: true });
        removed++;
      } catch {
        // ignore, will retry next run
      }
    }
    return { removed };
  }
}

export function createStorage({ dryRun = false } = {}) {
  return new LocalStorage(PUBLIC_DIR, { dryRun });
}
