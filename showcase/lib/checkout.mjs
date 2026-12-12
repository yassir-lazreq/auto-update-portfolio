/**
 * Repository checkout and upload filtering.
 *
 * `git clone --depth 1` is used instead of the API tarball: it is fast, works
 * for public repositories without credentials, and keeps binary files intact.
 * Nothing from the clone is executed — the files are only uploaded.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { lstatSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { CLONE_DIR } from "./env.mjs";
import { MAX_UPLOAD_MB, MAX_FILE_MB } from "./detect.mjs";

const run = promisify(execFile);

const EXCLUDED_DIRS = new Set([
  ".git",
  ".github",
  ".gitlab",
  "node_modules",
  "__pycache__",
  ".venv",
  "venv",
  "env",
  ".ipynb_checkpoints",
  ".mypy_cache",
  ".pytest_cache",
  ".ruff_cache",
  ".idea",
  ".vscode",
  ".eggs",
]);

const EXCLUDED_FILE = [
  /^\.env$/i,
  /^\.env\.(?!example$|sample$|template$)/i,
  /^\.ds_store$/i,
  /^thumbs\.db$/i,
  /\.pem$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /\.key$/i,
  /^id_rsa/i,
  /^id_ed25519/i,
  /^credentials\.json$/i,
  /^secrets?\.json$/i,
  /^\.npmrc$/i,
  /^\.pypirc$/i,
];

/** Files the deployer always regenerates. */
const REGENERATED = new Set(["readme.md", "requirements.txt", "dockerfile"]);

export function clonePath(owner, name) {
  return path.join(CLONE_DIR, `${owner}-${name}`.replace(/[^a-z0-9._-]+/gi, "-"));
}

/** Shallow clone of a public repository at its default branch. */
export async function checkoutRepo({ owner, name, branch, destination }) {
  rmSync(destination, { recursive: true, force: true });
  mkdirSync(path.dirname(destination), { recursive: true });

  await run(
    "git",
    [
      "-c",
      "core.hooksPath=",
      "-c",
      "advice.detachedHead=false",
      "clone",
      "--depth",
      "1",
      "--single-branch",
      "--branch",
      branch,
      `https://github.com/${owner}/${name}.git`,
      destination,
    ],
    {
      timeout: 300_000,
      maxBuffer: 4 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_LFS_SKIP_SMUDGE: "1" },
    }
  );

  return destination;
}

/**
 * Walk the checkout and return everything worth uploading.
 *
 * Git LFS pointers are skipped (they are ~130-byte text files, useless in a
 * Space); models referenced that way must be fetched by the app itself.
 */
export function collectUploadFiles(root) {
  const files = [];
  const skipped = [];
  let totalBytes = 0;
  const maxFileBytes = MAX_FILE_MB * 1024 * 1024;
  const maxTotalBytes = MAX_UPLOAD_MB * 1024 * 1024;

  const walk = (directory, prefix = "") => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name.toLowerCase())) continue;
        walk(path.join(directory, entry.name), relative);
        continue;
      }
      if (!entry.isFile()) {
        skipped.push({ path: relative, reason: "not_a_file" });
        continue;
      }

      const lower = entry.name.toLowerCase();
      if (EXCLUDED_FILE.some((pattern) => pattern.test(lower))) {
        skipped.push({ path: relative, reason: "secrets" });
        continue;
      }
      if (REGENERATED.has(relative.toLowerCase())) {
        skipped.push({ path: relative, reason: "regenerated" });
        continue;
      }

      const filePath = path.join(directory, entry.name);
      const stats = lstatSync(filePath);
      if (stats.size > maxFileBytes) {
        skipped.push({ path: relative, reason: "file_too_large" });
        continue;
      }
      if (totalBytes + stats.size > maxTotalBytes) {
        skipped.push({ path: relative, reason: "total_too_large" });
        continue;
      }

      const buffer = readFileSync(filePath);
      if (buffer.length < 200 && buffer.subarray(0, 40).toString("utf8").startsWith("version https://git-lfs")) {
        skipped.push({ path: relative, reason: "lfs_pointer" });
        continue;
      }

      totalBytes += buffer.length;
      files.push({ path: relative, content: buffer });
    }
  };

  walk(root);

  return { files, totalBytes, skipped };
}
