import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";

const DIR = path.join(process.cwd(), "data", ".cache");
const DEFAULT_TTL_MS = 60 * 60 * 1000;

type CacheEntry<T> = { t: number; e?: number; v: T };

/**
 * Tiny TTL file cache shared across build workers and server processes.
 * Used for GitHub API responses so parallel prerender workers don't hammer
 * the (heavily rate-limited) unauthenticated endpoints.
 *
 * Entries store an explicit expiry (`e`) so per-key TTLs can differ
 * (repo list 1h, readme 24h, og:image 7d, …). Legacy entries written before
 * `e` existed fall back to the default TTL measured from the write time `t`.
 */
export function fileCacheGet<T>(key: string): T | null {
  try {
    const file = path.join(DIR, `${key}.json`);
    if (!existsSync(file)) return null;
    const raw = JSON.parse(readFileSync(file, "utf-8")) as CacheEntry<T>;
    if (raw.e !== undefined ? Date.now() > raw.e : Date.now() - raw.t > DEFAULT_TTL_MS) {
      return null;
    }
    return raw.v;
  } catch {
    return null;
  }
}

/**
 * Read a cache entry even if its TTL has expired. Used as a stale-while-error
 * fallback so a transient upstream failure never blanks the site.
 */
export function fileCacheGetStale<T>(key: string): T | null {
  try {
    const file = path.join(DIR, `${key}.json`);
    if (!existsSync(file)) return null;
    const raw = JSON.parse(readFileSync(file, "utf-8")) as CacheEntry<T>;
    return raw.v;
  } catch {
    return null;
  }
}

export function fileCacheSet<T>(key: string, value: T, ttlMs = DEFAULT_TTL_MS): void {
  try {
    mkdirSync(DIR, { recursive: true });
    writeFileSync(
      path.join(DIR, `${key}.json`),
      JSON.stringify({ t: Date.now(), e: Date.now() + ttlMs, v: value }),
      "utf-8"
    );
  } catch {
    // e.g. read-only filesystem on serverless deployments — ignore
  }
}

/** Remove a single cache entry (used by the GitHub webhook for targeted invalidation). */
export function fileCacheDelete(key: string): void {
  try {
    rmSync(path.join(DIR, `${key}.json`), { force: true });
  } catch {
    // best-effort
  }
}
