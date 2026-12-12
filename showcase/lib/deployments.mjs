/**
 * Deployment ledger.
 *
 * `data/showcase/deployments.json` records every decision the deployer made:
 * what passed the suitability check, what was blocked and why, which Space was
 * created, and whether it is actually serving. It is committed, so the history
 * is reviewable and a failed build is never silently retried in a loop.
 *
 * The capture pipeline reads this file to use a verified Space as the demo URL
 * for repositories that have no homepage of their own.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DATA_DIR, DEPLOYMENTS_PATH } from "./env.mjs";

export const DEPLOYMENTS_SCHEMA_VERSION = 1;

export const STATUSES = ["blocked", "building", "published", "running", "failed"];

export function emptyDeployments(provider = "huggingface") {
  return {
    schema_version: DEPLOYMENTS_SCHEMA_VERSION,
    generated_at: null,
    provider,
    deployments: [],
  };
}

export function readDeployments() {
  if (!existsSync(DEPLOYMENTS_PATH)) return null;
  try {
    const parsed = JSON.parse(readFileSync(DEPLOYMENTS_PATH, "utf8"));
    if (!parsed || typeof parsed !== "object") return null;
    if (!Array.isArray(parsed.deployments)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function indexDeployments(ledger) {
  const map = new Map();
  for (const entry of ledger?.deployments ?? []) {
    if (entry?.repo) map.set(entry.repo, entry);
  }
  return map;
}

export function upsertDeployment(list, entry) {
  const index = list.findIndex((item) => item.repo === entry.repo);
  if (index === -1) return [...list, entry];
  const next = [...list];
  next[index] = { ...next[index], ...entry };
  return next;
}

/**
 * A Space is only linked from the portfolio when it is public, running and
 * verified. Private Spaces are reachable by the owner only, so they are useless
 * as a public demo link.
 */
export function publishedDemoUrl(entry) {
  if (!entry) return null;
  if (entry.status !== "published") return null;
  if (entry.visibility !== "public") return null;
  return entry.app_url ?? null;
}

/** repo name -> verified public demo URL. */
export function demoIndex(ledger) {
  const map = new Map();
  for (const entry of ledger?.deployments ?? []) {
    const url = publishedDemoUrl(entry);
    if (url) map.set(entry.repo, url);
  }
  return map;
}

export function writeDeployments(ledger) {
  mkdirSync(DATA_DIR, { recursive: true });
  const ordered = {
    schema_version: DEPLOYMENTS_SCHEMA_VERSION,
    generated_at: ledger.generated_at,
    provider: ledger.provider ?? "huggingface",
    deployments: [...ledger.deployments].sort((a, b) => {
      const left = `${b.pushed_at ?? ""}\u0000${a.repo ?? ""}`;
      const right = `${a.pushed_at ?? ""}\u0000${b.repo ?? ""}`;
      return left.localeCompare(right);
    }),
  };
  writeFileSync(DEPLOYMENTS_PATH, `${JSON.stringify(ordered, null, 2)}\n`, "utf8");
  return ordered;
}

export function deploymentStats(ledger) {
  const counts = { blocked: 0, building: 0, published: 0, running: 0, failed: 0 };
  for (const entry of ledger?.deployments ?? []) {
    if (entry.status in counts) counts[entry.status]++;
  }
  return { total: ledger?.deployments?.length ?? 0, ...counts };
}
