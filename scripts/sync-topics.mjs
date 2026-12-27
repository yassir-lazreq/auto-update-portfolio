#!/usr/bin/env node
/**
 * Infer and sync GitHub repository topics for every public repository.
 *
 * GitHub topics are repository metadata, not files — they live outside git and
 * are only editable through the GitHub API. This script:
 *   1. lists your public, non-fork, non-archived repositories;
 *   2. reads each repository's tree, README and manifests (no code execution);
 *   3. infers missing topics deterministically (`showcase/lib/topics.mjs`);
 *   4. preserves every existing topic and only ADDS inferred ones (max 20).
 *
 * By default it only fills repositories that currently have zero topics, which
 * is the "I forgot to tag this repo" case. Use `--all` to enrich tagged repos
 * too. Dry-run is the default; pass `--apply` to write to GitHub.
 *
 * Authentication:
 *   - writes: `TOPICS_TOKEN` (PAT with administration write / classic repo
 *     scope), or `git credential fill` locally (reuses your git login);
 *   - reads:  `TOPICS_TOKEN`, `SHOWCASE_GITHUB_TOKEN`, `GITHUB_TOKEN`, or the
 *     local git credential helper.
 *
 * Usage:
 *   node scripts/sync-topics.mjs                 # dry-run, repos with no topics
 *   node scripts/sync-topics.mjs --all           # dry-run, include tagged repos
 *   node scripts/sync-topics.mjs --apply         # fill repos with no topics
 *   node scripts/sync-topics.mjs --apply --all   # enrich every public repo
 *   node scripts/sync-topics.mjs --repo NAME --apply
 */
import { execFileSync } from "node:child_process";
import { loadEnv } from "../showcase/lib/env.mjs";
import { inferTopics, mergeTopics } from "../showcase/lib/topics.mjs";

const API = "https://api.github.com";
const USER_AGENT = "portfolio-sync-topics";
const MAX_TEXT_FILE_BYTES = 400_000;
const MAX_SOURCE_FILE_BYTES = 150_000;

function parseArgs(argv) {
  const opts = { apply: false, all: false, repos: [], limit: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--apply") opts.apply = true;
    else if (arg === "--dry-run") opts.apply = false;
    else if (arg === "--all") opts.all = true;
    else if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--repo" || arg === "-r") {
      const value = argv[++i];
      if (!value) throw new Error(`${arg} needs a repository name`);
      opts.repos.push(value);
    } else if (arg.startsWith("--repo=")) {
      opts.repos.push(arg.slice("--repo=".length));
    } else if (arg === "--limit") {
      const value = Number(argv[++i]);
      if (!Number.isInteger(value) || value < 1) throw new Error("--limit must be a positive integer");
      opts.limit = value;
    } else if (arg.startsWith("--limit=")) {
      const value = Number(arg.slice("--limit=".length));
      if (!Number.isInteger(value) || value < 1) throw new Error("--limit must be a positive integer");
      opts.limit = value;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return opts;
}

function printHelp() {
  console.log(`Sync inferred topics to public GitHub repositories.

Options:
  --apply          Write changes to GitHub (default: dry-run)
  --all            Also enrich repositories that already have topics
  --repo <name>    Only process this repository (repeatable)
  --limit <n>      Only process the N most recently updated repositories
  -h, --help       Show this help

Authentication:
  TOPICS_TOKEN                 PAT with repository administration write access
                               (fine-grained: Administration read/write;
                               classic: repo scope) — also used by GitHub Actions
  SHOWCASE_GITHUB_TOKEN /      Read-only token for listing repositories
  GITHUB_TOKEN
  git credential fill          Fallback for writes when running locally`);
}

function envValue(name) {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : null;
}

function gitCredentialToken() {
  // The CI runner has no credential helper; avoid waiting on it there.
  if (process.env.CI) return null;
  try {
    const out = execFileSync("git", ["credential", "fill"], {
      input: "protocol=https\nhost=github.com\n\n",
      encoding: "utf8",
      stdio: ["pipe", "pipe", "ignore"],
      timeout: 10_000,
    });
    for (const line of out.split(/\r?\n/)) {
      if (line.startsWith("password=")) return line.slice("password=".length) || null;
    }
  } catch {
    return null;
  }
  return null;
}

class GitHubError extends Error {
  constructor(status, message, method, url) {
    super(`GitHub ${status} ${method} ${url}: ${message}`);
    this.status = status;
  }
}

async function github(token, method, url, body) {
  const res = await fetch(url, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": USER_AGENT,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}

async function githubJson(token, url) {
  const res = await github(token, "GET", url);
  if (!res.ok) {
    throw new GitHubError(res.status, res.text.slice(0, 200), "GET", url);
  }
  return JSON.parse(res.text);
}

async function listPublicRepos(token) {
  const repos = [];
  for (let page = 1; page <= 10; page++) {
    const batch = await githubJson(
      token,
      `${API}/user/repos?per_page=100&affiliation=owner&sort=updated&page=${page}`
    );
    if (!Array.isArray(batch) || batch.length === 0) break;
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  return repos.filter((repo) => !repo.private && !repo.fork && !repo.archived);
}

function rawUrl(owner, repo, ref, filePath) {
  const encodedRef = ref.split("/").map(encodeURIComponent).join("/");
  const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
  return `https://raw.githubusercontent.com/${owner}/${repo}/${encodedRef}/${encodedPath}`;
}

async function fetchRaw(owner, repo, ref, filePath) {
  try {
    const res = await fetch(rawUrl(owner, repo, ref, filePath), {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function pickReadmePath(paths) {
  const byLower = new Map(paths.map((p) => [p.toLowerCase(), p]));
  for (const candidate of ["readme.md", "readme.rst", "readme.txt", "readme"]) {
    if (byLower.has(candidate)) return byLower.get(candidate);
  }
  const nested = paths
    .filter((p) => {
      const parts = p.toLowerCase().split("/");
      return /^readme(\.|$)/.test(parts[parts.length - 1] ?? "");
    })
    .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b));
  return nested[0] ?? null;
}

function pickSourcePath(paths) {
  const extensions = new Set([
    ".c",
    ".py",
    ".js",
    ".ts",
    ".php",
    ".java",
    ".cpp",
    ".rb",
    ".go",
    ".rs",
  ]);
  const skipped = /(^|\/)(node_modules|vendor|dist|build|\.github|\.vscode)\//i;
  return (
    paths
      .filter((p) => {
        const lower = p.toLowerCase();
        if (skipped.test(lower)) return false;
        const base = lower.split("/").pop() ?? "";
        const dot = base.lastIndexOf(".");
        return dot > 0 && extensions.has(base.slice(dot));
      })
      .sort(
        (a, b) =>
          a.split("/").length - b.split("/").length ||
          a.length - b.length ||
          a.localeCompare(b)
      )[0] ?? null
  );
}

async function collectRepoInputs(token, repo) {
  const owner = repo.owner.login;
  const branch = repo.default_branch;
  let paths = [];
  let sizeByPath = new Map();

  try {
    const tree = await githubJson(
      token,
      `${API}/repos/${owner}/${repo.name}/git/trees/${encodeURIComponent(branch)}?recursive=1`
    );
    const blobs = Array.isArray(tree.tree) ? tree.tree.filter((node) => node.type === "blob") : [];
    paths = blobs.map((node) => node.path).filter((p) => typeof p === "string");
    sizeByPath = new Map(blobs.map((node) => [node.path.toLowerCase(), node.size]));
  } catch (error) {
    // An empty repository has no tree (409 Git Repository is empty). Topic
    // inference still works from its name/description, so keep going.
    if (error instanceof GitHubError && error.status !== 409 && error.status !== 404) {
      console.warn(`warning: could not read tree for ${repo.name}: ${error.message}`);
    }
  }

  const readable = (filePath, maxBytes) => {
    const size = sizeByPath.get(filePath.toLowerCase());
    return size === undefined || size <= maxBytes;
  };
  const rootFile = (name) => paths.find((p) => p.toLowerCase() === name);

  async function readRoot(name) {
    const file = rootFile(name);
    if (!file || !readable(file, MAX_TEXT_FILE_BYTES)) return null;
    return fetchRaw(owner, repo.name, branch, file);
  }

  const [packageJson, requirements, pyproject, composerJson, manifestJson] = await Promise.all([
    readRoot("package.json"),
    readRoot("requirements.txt"),
    readRoot("pyproject.toml"),
    readRoot("composer.json"),
    readRoot("manifest.json"),
  ]);

  let readme = null;
  const readmePath = pickReadmePath(paths);
  if (readmePath && readable(readmePath, MAX_TEXT_FILE_BYTES)) {
    const text = await fetchRaw(owner, repo.name, branch, readmePath);
    if (text) readme = text.slice(0, 120_000);
  }

  // C course repositories often have neither README nor description. Read one
  // small source file so source-code hints (console app, chatbot, ...) work.
  let sourceText = null;
  if (!readme && !repo.description) {
    const sourcePath = pickSourcePath(paths);
    if (sourcePath && readable(sourcePath, MAX_SOURCE_FILE_BYTES)) {
      const text = await fetchRaw(owner, repo.name, branch, sourcePath);
      if (text) sourceText = text.slice(0, 60_000);
    }
  }

  return {
    name: repo.name,
    owner,
    description: repo.description ?? null,
    language: repo.language ?? null,
    paths,
    readme,
    sourceText,
    packageJson,
    requirements,
    pyproject,
    composerJson,
    manifestJson,
  };
}

async function putTopics(tokens, fullName, names, state) {
  const order = state.writeToken
    ? [state.writeToken, ...tokens.filter((token) => token !== state.writeToken)]
    : tokens;
  let lastForbidden = "";
  for (const token of order) {
    const res = await github(
      token,
      "PUT",
      `${API}/repos/${fullName}/topics`,
      { names }
    );
    if (res.ok) {
      state.writeToken = token;
      return;
    }
    if (res.status === 401 || res.status === 403) {
      lastForbidden = res.text.slice(0, 200);
      continue;
    }
    throw new GitHubError(res.status, res.text.slice(0, 200), "PUT", `/repos/${fullName}/topics`);
  }
  throw new Error(
    `No write token could update topics for ${fullName}. ` +
      `Set TOPICS_TOKEN to a PAT with repository administration write access ` +
      `(fine-grained: Administration read/write; classic: repo scope). ${lastForbidden}`
  );
}

async function main() {
  loadEnv();
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const explicitWrite = envValue("TOPICS_TOKEN");
  const readToken =
    explicitWrite ||
    envValue("SHOWCASE_GITHUB_TOKEN") ||
    envValue("GITHUB_TOKEN") ||
    gitCredentialToken();
  if (!readToken) {
    throw new Error(
      "No GitHub token found. Set GITHUB_TOKEN or TOPICS_TOKEN in .env.local, " +
        "or sign in with git so `git credential fill` can provide one."
    );
  }

  let repos = await listPublicRepos(readToken);
  let missingRequested = [];
  if (opts.repos.length > 0) {
    const wanted = [...new Set(opts.repos.map((name) => name.toLowerCase()))];
    const available = new Set(repos.map((repo) => repo.name.toLowerCase()));
    missingRequested = wanted.filter((name) => !available.has(name));
    for (const name of missingRequested) {
      console.warn(`warning: not found among your public active repositories: ${name}`);
    }
    const wantedSet = new Set(wanted);
    repos = repos.filter((repo) => wantedSet.has(repo.name.toLowerCase()));
  }
  if (opts.limit) repos = repos.slice(0, opts.limit);
  if (repos.length === 0) {
    console.log("No public repositories matched.");
    if (missingRequested.length) process.exitCode = 1;
    return;
  }

  const writeTokens = opts.apply
    ? [
        ...new Set(
          [
            explicitWrite,
            gitCredentialToken(),
            envValue("SHOWCASE_GITHUB_TOKEN"),
            envValue("GITHUB_TOKEN"),
          ].filter(Boolean)
        ),
      ]
    : [];
  if (opts.apply && writeTokens.length === 0) {
    throw new Error("No write token available for --apply. Set TOPICS_TOKEN.");
  }

  const state = { writeToken: null };
  let changed = 0;
  let alreadyTagged = 0;
  let noInference = 0;
  let failed = 0;

  for (const repo of repos) {
    const existing = Array.isArray(repo.topics) ? repo.topics : [];
    if (existing.length > 0 && !opts.all) {
      alreadyTagged++;
      continue;
    }

    const input = await collectRepoInputs(readToken, repo);
    const inferred = inferTopics(input);
    const { next, added, overflow } = mergeTopics(existing, inferred);
    if (added.length === 0) {
      noInference++;
      continue;
    }

    changed++;
    const kept = existing.length > 0 ? ` (kept ${existing.length})` : "";
    const overflowNote = overflow.length > 0 ? ` [overflow: ${overflow.join(", ")}]` : "";
    if (!opts.apply) {
      console.log(`${repo.name}: +${added.join(", ")}${kept}${overflowNote}`);
      continue;
    }

    try {
      await putTopics(writeTokens, repo.full_name, next, state);
      console.log(`updated ${repo.name}: +${added.join(", ")}${kept}${overflowNote}`);
    } catch (error) {
      failed++;
      console.error(`failed ${repo.name}: ${error.message}`);
    }
  }

  const verb = opts.apply ? "updated" : "would update";
  console.log(
    `${repos.length} scanned · ${changed} ${verb} · ${alreadyTagged} skipped (already tagged) · ` +
      `${noInference} without inferred topics${failed ? ` · ${failed} failed` : ""}`
  );
  if (!opts.apply) {
    console.log("Dry run — re-run with --apply to update GitHub.");
  }
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
