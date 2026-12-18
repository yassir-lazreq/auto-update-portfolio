#!/usr/bin/env node
/**
 * Project showcase pipeline.
 *
 * Discovery -> fingerprint -> classify -> capture -> manifest.
 *
 * For every public, non-fork, non-archived repository it produces exactly one
 * honest primary visual:
 *   1. live_screenshot  — a real screenshot of a live demo URL
 *   2. readme_image     — the best usable image mirrored from the README
 *   3. cover_only       — nothing usable; the site renders its generated cover
 *
 * Deployment is a separate pass (`showcase/deploy.mjs`): a verified public
 * Hugging Face Space is picked up here as the demo URL, so a deployed app gets
 * a real screenshot without any manual step. Unchanged repositories are skipped
 * without a single GitHub API call.
 *
 * Usage:
 *   node showcase/run.mjs                    # full run
 *   node showcase/run.mjs --limit 5          # first 5 repos, full manifest merge
 *   node showcase/run.mjs --repo MediCare-   # single repo (repeatable)
 *   node showcase/run.mjs --force            # ignore fingerprint
 *   node showcase/run.mjs --no-screenshot    # README images + covers only
 *   node showcase/run.mjs --allow-shrink     # accept discovery of far fewer repos
 *   node showcase/run.mjs --dry-run          # no writes
 */
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { loadEnv, githubToken, githubUsername, ROOT } from "./lib/env.mjs";
import { listPublicRepos, latestCommitSha, getReadme, rawFile } from "./lib/github.mjs";
import { readTree } from "./lib/tree.mjs";
import { mapPool } from "./lib/parallel.mjs";
import { classifyRepo } from "./lib/classify.mjs";
import { extractReadmeImages, findDemoCandidates, readmeBaseUrl } from "./lib/readme.mjs";
import { imageInfo, isUsableImage, extensionFor, ACCEPTED_IMAGE_TYPES } from "./lib/images.mjs";
import { captureUrl, closeBrowser } from "./lib/screenshot.mjs";
import { safeFetchBuffer, probeUrl } from "./lib/net.mjs";
import { createStorage, assetKey } from "./lib/storage.mjs";
import { demoIndex, readDeployments } from "./lib/deployments.mjs";
import { entryMatchesDemos, hostedIndex, readHosted } from "./lib/hosted.mjs";
import { coverageCheck } from "./lib/guard.mjs";
import {
  emptyManifest,
  indexByRepo,
  isFresh,
  primaryAsset,
  readManifest,
  writeManifest,
  manifestStats,
} from "./lib/manifest.mjs";

/* ── CLI ─────────────────────────────────────────────────────────────── */

function parseArgs(argv) {
  const options = {
    repos: [],
    limit: Infinity,
    force: false,
    screenshot: true,
    dryRun: false,
    concurrency: 3,
    allowShrink: false,
    verbose: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--repo") options.repos.push(argv[++i]);
    else if (arg.startsWith("--repo=")) options.repos.push(arg.slice(7));
    else if (arg === "--limit") options.limit = Number(argv[++i]) || Infinity;
    else if (arg.startsWith("--limit=")) options.limit = Number(arg.slice(8)) || Infinity;
    else if (arg === "--concurrency") options.concurrency = Math.max(1, Number(argv[++i]) || 3);
    else if (arg.startsWith("--concurrency=")) options.concurrency = Math.max(1, Number(arg.slice(14)) || 3);
    else if (arg === "--force") options.force = true;
    else if (arg === "--no-screenshot") options.screenshot = false;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--allow-shrink") options.allowShrink = true;
    else if (arg === "--verbose" || arg === "-v") options.verbose = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node showcase/run.mjs [--repo NAME]... [--limit N] [--concurrency N] [--force] [--no-screenshot] [--dry-run] [--allow-shrink] [--verbose]"
      );
      process.exit(0);
    }
  }
  return options;
}

/* ── helpers ─────────────────────────────────────────────────────────── */

const nowIso = () => new Date().toISOString();

/** Short content hash so an improved capture gets a new, cache-safe URL. */
const contentHash = (buffer) => createHash("sha256").update(buffer).digest("hex").slice(0, 6);

function assetFileExists(url) {
  if (!url || !url.startsWith("/showcase/")) return true;
  return existsSync(path.join(ROOT, "public", url));
}

/* ── capture ─────────────────────────────────────────────────────────── */

async function classify(owner, repo, ref, tree) {
  const lower = tree.paths.map((p) => p.toLowerCase());
  const packageJson = lower.includes("package.json")
    ? await rawFile(owner, repo, ref, "package.json")
    : null;
  const requirementsPath =
    tree.paths.find((p) => /^requirements.*\.txt$/i.test(p)) ??
    tree.paths.find((p) => p.toLowerCase() === "requirements.txt") ??
    null;
  const requirements = requirementsPath ? await rawFile(owner, repo, ref, requirementsPath) : null;
  const pyproject = lower.includes("pyproject.toml")
    ? await rawFile(owner, repo, ref, "pyproject.toml")
    : null;

  return classifyRepo({
    paths: tree.paths,
    packageJson,
    requirements,
    pyproject,
  });
}

async function tryLiveScreenshot({ repo, readmeText, options, storage, log, extraDemos = [], outcomes = {} }) {
  if (!options.screenshot) return null;

  const candidates = findDemoCandidates({
    homepage: repo.homepage,
    text: readmeText,
    repoName: repo.name,
    owner: repo.owner,
    extra: extraDemos,
  }).slice(0, 4);

  for (const candidate of candidates) {
    // A recorded demo already passed verification; send the browser straight to
    // it. Its public URL may answer with an auth redirect that only a browser
    // completes, so an HTTP probe here would reject a healthy app.
    let target = candidate.url;
    if (!candidate.verified) {
      const probe = await probeUrl(candidate.url).catch(() => ({ ok: false, reason: "unreachable" }));
      if (!probe.ok) {
        log(`  demo rejected (${probe.reason}): ${candidate.url}`);
        continue;
      }
      target = probe.finalUrl ?? candidate.url;
    }

    const capture = await captureUrl(target);
    if (!capture.ok) {
      // A sleeping demo or a platform error page (e.g. a rebuild in progress)
      // says nothing about the project; keep the last good cover and retry.
      if (capture.reason === "asleep" || capture.reason?.startsWith("error_page")) {
        outcomes.transient = true;
      }
      log(`  screenshot rejected (${capture.reason}): ${candidate.url}`);
      continue;
    }

    const key = assetKey(repo.name, repo.headSha, "png", contentHash(capture.buffer));
    const stored = await storage.put(key, capture.buffer);
    log(`  screenshot ok: ${candidate.url}`);
    return {
      asset: {
        type: "primary",
        method: "live_screenshot",
        url: stored.url,
        source_url: target,
        commit_sha: repo.headSha,
        content_type: "image/png",
        width: capture.meta?.width ?? 1280,
        height: capture.meta?.height ?? 800,
        bytes: stored.bytes,
        fetched_at: nowIso(),
      },
      demoUrl: target,
      demoSource: candidate.source,
    };
  }

  return null;
}

async function tryReadmeImage({ repo, readme, storage, log }) {
  if (!readme?.text) return null;

  const baseUrl = readmeBaseUrl(repo.owner, repo.name, repo.defaultBranch, readme.path);
  const candidates = extractReadmeImages(readme.text, baseUrl).slice(0, 6);

  for (const candidate of candidates) {
    try {
      const { buffer, contentType } = await safeFetchBuffer(candidate.url, {
        maxBytes: 5 * 1024 * 1024,
        allowedTypes: ACCEPTED_IMAGE_TYPES,
      });
      const info = imageInfo(buffer);
      if (!isUsableImage(info)) {
        log(`  readme image skipped (${info?.format ?? "unknown"} ${info?.width ?? "?"}x${info?.height ?? "?"})`);
        continue;
      }
      const extension = extensionFor(info.format);
      const key = assetKey(repo.name, repo.headSha, extension, contentHash(buffer));
      const stored = await storage.put(key, buffer);
      log(`  readme image ok: ${info.width}x${info.height} ${contentType}`);
      return {
        asset: {
          type: "primary",
          method: "readme_image",
          url: stored.url,
          source_url: candidate.url,
          commit_sha: repo.headSha,
          source_sha: readme.sha ?? null,
          content_type: contentType,
          width: info.width,
          height: info.height,
          bytes: stored.bytes,
          fetched_at: nowIso(),
        },
      };
    } catch (error) {
      log(`  readme image rejected (${error.message})`);
    }
  }

  return null;
}

async function processRepo(repo, context) {
  const { options, previousIndex, storage, log, spaceDemos, hostedDemos } = context;
  const spaceDemo = spaceDemos.get(repo.name) ?? null;
  const hosted = hostedDemos.get(repo.name) ?? null;

  // Demos the pipeline can vouch for: a Space it deployed, or a host the owner
  // recorded (Streamlit Community Cloud and friends, see hosted.json). Both
  // outrank a README link, and a new demo URL invalidates the cached capture.
  const verifiedDemos = [
    ...(spaceDemo ? [{ url: spaceDemo, source: "huggingface_space" }] : []),
    ...(hosted ? [{ url: hosted.url, source: hosted.source }] : []),
  ];
  const demoCheck = (entry) => entryMatchesDemos(entry, verifiedDemos);

  const previous = previousIndex.get(repo.name);

  // Cheap fingerprint: pushed_at moves on every commit, so an unchanged value
  // means the commit SHA and README are unchanged too. Zero API calls.
  if (
    !options.force &&
    previous &&
    !previous.stale &&
    previous.pushed_at === repo.pushedAt &&
    demoCheck(previous) &&
    isFresh(previous, { commitSha: previous.commit_sha, readmeSha: previous.readme_sha, pushedAt: repo.pushedAt }) &&
    (previous.status === "cover_only" || assetFileExists(primaryAsset(previous)?.url))
  ) {
    log("unchanged (cached)");
    return { entry: { ...previous }, reused: true };
  }

  const headSha = await latestCommitSha(repo.owner, repo.name, repo.defaultBranch);
  const readme = await getReadme(repo.owner, repo.name, headSha ?? repo.defaultBranch);
  const readmeSha = readme?.sha ?? null;

  if (
    !options.force &&
    previous &&
    !previous.stale &&
    headSha &&
    previous.commit_sha === headSha &&
    demoCheck(previous) &&
    (previous.readme_sha ?? null) === readmeSha &&
    previous.status !== "failed" &&
    (previous.status === "cover_only" || assetFileExists(primaryAsset(previous)?.url))
  ) {
    // Same commit + same README: keep the existing asset, refresh bookkeeping.
    log("unchanged (same commit)");
    return { entry: { ...previous, pushed_at: repo.pushedAt }, reused: true };
  }

  const tree = await readTree(repo.owner, repo.name, headSha ?? repo.defaultBranch);
  const classification = await classify(
    repo.owner,
    repo.name,
    headSha ?? repo.defaultBranch,
    tree
  );
  log(`type=${classification.type} (${classification.evidence})`);

  const entry = {
    repo: repo.name,
    owner: repo.owner,
    url: repo.url,
    type: classification.type,
    classification: classification.evidence,
    status: "cover_only",
    commit_sha: headSha,
    readme_sha: readmeSha,
    pushed_at: repo.pushedAt,
    demo_url: null,
    demo_source: null,
    generated_at: nowIso(),
    assets: [],
    failure_reason: null,
  };

  const outcomes = { transient: false };
  const live = await tryLiveScreenshot({
    repo: { ...repo, headSha },
    readmeText: readme?.text,
    options,
    storage,
    log,
    extraDemos: verifiedDemos,
    outcomes,
  });

  if (live) {
    entry.status = "screenshot";
    entry.demo_url = live.demoUrl;
    entry.demo_source = live.demoSource;
    entry.assets = [live.asset];
    return { entry };
  }

  // A sleeping demo or a platform error is not a broken project. Keep the last
  // real capture instead of replacing it with a cover, and mark the entry stale
  // so the next run tries again once the demo is healthy.
  if (
    outcomes.transient &&
    previous?.status === "screenshot" &&
    assetFileExists(primaryAsset(previous)?.url)
  ) {
    log("demo unavailable -> keeping previous cover");
    return { entry: { ...previous, pushed_at: repo.pushedAt, stale: true }, reused: true };
  }

  const mirrored = await tryReadmeImage({
    repo: { ...repo, headSha },
    readme,
    storage,
    log,
  });

  if (mirrored) {
    entry.status = "readme_image";
    entry.assets = [mirrored.asset];
    return { entry };
  }

  // A live demo that could not be screenshotted is still worth linking to.
  const fallbackDemo = findDemoCandidates({
    homepage: repo.homepage,
    text: readme?.text,
    repoName: repo.name,
    owner: repo.owner,
    extra: verifiedDemos,
  })[0];
  if (fallbackDemo) {
    entry.demo_url = fallbackDemo.url;
    entry.demo_source = fallbackDemo.source;
  }

  log("no usable visual -> cover_only");
  return { entry };
}

/* ── main ────────────────────────────────────────────────────────────── */

async function main() {
  const options = parseArgs(process.argv.slice(2));
  loadEnv();

  const user = githubUsername();
  const token = githubToken();
  if (!token) {
    console.warn("! No GitHub token found (set SHOWCASE_GITHUB_TOKEN). Rate limit is 60 req/h.");
  }

  const storage = createStorage({ dryRun: options.dryRun });
  if (!options.dryRun) await storage.init();

  const previous = readManifest() ?? emptyManifest(user);
  const previousIndex = indexByRepo(previous);

  let repos = await listPublicRepos(user);

  // A degraded token (for example the workflow's built-in GITHUB_TOKEN, which
  // only sees this repository) lists almost nothing. Treating that as "all the
  // other repositories were deleted" would rewrite the manifest to a single
  // entry and prune every screenshot, so refuse instead.
  const isFullRun = !options.repos.length && !Number.isFinite(options.limit);
  if (isFullRun) {
    const check = coverageCheck({
      discovered: repos.length,
      previous: previous.repos.length,
      allowShrink: options.allowShrink,
    });
    if (!check.ok) {
      console.error(`Refusing to continue: ${check.reason}`);
      process.exit(1);
    }
  }

  if (options.repos.length) {
    const wanted = new Set(options.repos.map((r) => r.toLowerCase()));
    repos = repos.filter((repo) => wanted.has(repo.name.toLowerCase()));
  }
  if (Number.isFinite(options.limit)) repos = repos.slice(0, options.limit);

  console.log(`Showcase: ${repos.length} repo(s), concurrency ${options.concurrency}, screenshot=${options.screenshot}`);
  console.log(`Manifest: ${previous.repos.length} existing entries\n`);

  const spaceDemos = demoIndex(readDeployments());
  if (spaceDemos.size) {
    console.log(`Deployed demos: ${spaceDemos.size} verified Space(s) will be captured as demo URLs.`);
  }
  const hostedDemos = hostedIndex(readHosted());
  if (hostedDemos.size) {
    console.log(`Hosted demos: ${hostedDemos.size} recorded app(s) will be captured as demo URLs.`);
  }
  let completed = 0;

  const results = await mapPool(repos, options.concurrency, async (repo) => {
    const log = (message) => {
      if (options.verbose || !message.startsWith("  ")) {
        console.log(`[${repo.name}] ${message}`);
      }
    };
    try {
      const { entry, reused } = await processRepo(repo, {
        options,
        previousIndex,
        storage,
        spaceDemos,
        hostedDemos,
        log,
      });
      completed++;
      console.log(
        `[${completed}/${repos.length}] ${repo.name} -> ${entry.status}${reused ? " (reused)" : ""}`
      );
      return entry;
    } catch (error) {
      completed++;
      console.error(`[${completed}/${repos.length}] ${repo.name} -> failed: ${error.message}`);
      const prior = previousIndex.get(repo.name);
      return {
        repo: repo.name,
        owner: repo.owner,
        url: repo.url,
        type: prior?.type ?? "other",
        classification: prior?.classification ?? null,
        status: "failed",
        commit_sha: null,
        readme_sha: null,
        pushed_at: repo.pushedAt,
        demo_url: prior?.demo_url ?? null,
        demo_source: prior?.demo_source ?? null,
        generated_at: nowIso(),
        assets: prior?.assets ?? [],
        failure_reason: error.name === "BlockedUrlError" ? "ssrf_blocked" : "github_error",
      };
    }
  });

  const merged = isFullRun
    ? results
    : (() => {
        const byName = new Map(previous.repos.map((entry) => [entry.repo, entry]));
        for (const entry of results) byName.set(entry.repo, entry);
        return [...byName.values()];
      })();

  // Avoid a no-op commit every week: only rewrite the manifest (and its
  // timestamp) when at least one repository entry actually changed.
  const sortForCompare = (list) =>
    [...list].sort((a, b) => {
      const left = `${b.pushed_at ?? ""}\u0000${a.repo ?? ""}`;
      const right = `${a.pushed_at ?? ""}\u0000${b.repo ?? ""}`;
      return left.localeCompare(right);
    });
  const changed =
    JSON.stringify(sortForCompare(merged)) !== JSON.stringify(sortForCompare(previous.repos));

  const manifest = {
    schema_version: 1,
    generated_at: changed ? nowIso() : previous.generated_at ?? nowIso(),
    username: user,
    repos: merged,
  };

  if (options.dryRun) {
    console.log(`\nDry run: no files written (${changed ? "would change" : "no changes"}).`);
  } else if (!changed) {
    console.log("\nNo repository changed; manifest left untouched.");
  } else {
    const referenced = merged.flatMap((entry) =>
      (entry.assets ?? []).map((asset) => asset.url).filter(Boolean)
    );
    const { removed } = await storage.prune(referenced);
    const written = writeManifest(manifest);
    console.log(`\nManifest written: ${written.repos.length} repos`);
    if (removed) console.log(`Pruned ${removed} unreferenced asset(s)`);
  }

  const stats = manifestStats(manifest);
  console.log(
    `Statuses: ${stats.screenshot} screenshot, ${stats.readme_image} readme image, ${stats.cover_only} cover only, ${stats.failed} failed`
  );

  await closeBrowser();
}

main().catch(async (error) => {
  console.error(error);
  await closeBrowser().catch(() => {});
  process.exit(1);
});
