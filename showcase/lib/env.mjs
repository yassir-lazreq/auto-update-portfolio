/**
 * Minimal .env loader for the showcase pipeline.
 *
 * The portfolio's deploy script already loads `.env.local`; the pipeline runs
 * standalone (locally or in GitHub Actions), so it needs the same behaviour.
 * Process environment always wins over file values.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DATA_DIR = path.join(ROOT, "data", "showcase");
export const PUBLIC_DIR = path.join(ROOT, "public", "showcase");
export const MANIFEST_PATH = path.join(DATA_DIR, "manifest.json");
export const DEPLOYMENTS_PATH = path.join(DATA_DIR, "deployments.json");
export const CACHE_DIR = path.join(ROOT, "data", ".cache", "showcase");
export const CLONE_DIR = path.join(CACHE_DIR, "clones");

export function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    const filePath = path.join(ROOT, file);
    if (!existsSync(filePath)) continue;
    let text;
    try {
      text = readFileSync(filePath, "utf8");
    } catch {
      continue;
    }
    for (const line of text.split(/\r?\n/)) {
      if (!line || /^\s*#/.test(line)) continue;
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match) continue;
      const [, key, rawValue] = match;
      if (process.env[key] !== undefined) continue;
      let value = rawValue;
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}

export function githubToken() {
  return process.env.SHOWCASE_GITHUB_TOKEN || process.env.GITHUB_TOKEN || null;
}

export function githubUsername() {
  return process.env.SHOWCASE_GITHUB_USER || process.env.GITHUB_USER || "yassir-lazreq";
}

/** Hugging Face write token used by the Space deployer. Never logged. */
export function hfToken() {
  return process.env.HF_TOKEN || process.env.HUGGINGFACE_TOKEN || null;
}

/** Optional explicit namespace; otherwise resolved from the token. */
export function hfNamespace() {
  return process.env.HF_NAMESPACE || null;
}

/** Free accounts can host a fixed number of ZeroGPU Spaces. */
export function hfSpaceBudget() {
  const raw = Number(process.env.HF_SPACE_BUDGET);
  return Number.isFinite(raw) && raw > 0 ? raw : null;
}
