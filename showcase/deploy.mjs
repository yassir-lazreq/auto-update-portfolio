#!/usr/bin/env node
/**
 * Automatic Hugging Face Space deployment.
 *
 *   discover -> suitability check -> package -> push -> build -> verify -> ledger
 *
 * Only repositories that pass every check are deployed. The pipeline never runs
 * repository code: the build happens on Hugging Face infrastructure, and a Space
 * is only linked from the portfolio once it is publicly serving.
 *
 * Hugging Face's free tier only covers Gradio Spaces (up to two, on the ZeroGPU
 * allowance). Docker Spaces — Streamlit, FastAPI, Flask — require a PRO account;
 * those repositories are reported as `paid_plan_required` instead of failing.
 *
 * Usage:
 *   node showcase/deploy.mjs                 # deploy up to --max new Spaces
 *   node showcase/deploy.mjs --dry-run       # analyse only, never write/push
 *   node showcase/deploy.mjs --repo NAME     # one repository
 *   node showcase/deploy.mjs --public        # visibility (default: public)
 *   node showcase/deploy.mjs --no-wait       # don't block on the build
 *   node showcase/deploy.mjs --force         # re-check unchanged repositories
 */
import { loadEnv, githubUsername, hfToken, hfNamespace, hfSpaceBudget } from "./lib/env.mjs";
import { rmSync } from "node:fs";import { listPublicRepos, latestCommitSha, getReadme, rawFile } from "./lib/github.mjs";
import { readTree } from "./lib/tree.mjs";
import { mapPool } from "./lib/parallel.mjs";
import { analyzeRepo, rankEntryPaths } from "./lib/detect.mjs";
import { decideDeployment, isRetryableBlocked } from "./lib/policy.mjs";
import { hostedIndex, readHosted } from "./lib/hosted.mjs";
import {
  buildRequirements,
  buildSpaceFiles,
  ensureSpace,
  getSpaceState,
  hfIdentity,
  listOwnedSpaces,
  pushSpaceFiles,
  smokeCheck,
  spaceAppUrl,
  spaceId,
  waitForSpace,
} from "./lib/spaces.mjs";
import { checkoutRepo, clonePath, collectUploadFiles } from "./lib/checkout.mjs";
import { indexByRepo, readManifest } from "./lib/manifest.mjs";
import {
  deploymentStats,
  emptyDeployments,
  indexDeployments,
  readDeployments,
  upsertDeployment,
  writeDeployments,
} from "./lib/deployments.mjs";

/* ── CLI ─────────────────────────────────────────────────────────────── */

function parseArgs(argv) {
  const options = {
    repos: [],
    limit: Infinity,
    max: 2,
    force: false,
    dryRun: false,
    noWait: false,
    visibility: "public",
    timeoutMs: 15 * 60 * 1000,
    verbose: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--repo") options.repos.push(argv[++i]);
    else if (arg.startsWith("--repo=")) options.repos.push(arg.slice(7));
    else if (arg === "--limit") options.limit = Number(argv[++i]) || Infinity;
    else if (arg.startsWith("--limit=")) options.limit = Number(arg.slice(8)) || Infinity;
    else if (arg === "--max") options.max = Math.max(1, Number(argv[++i]) || 2);
    else if (arg.startsWith("--max=")) options.max = Math.max(1, Number(arg.slice(6)) || 2);
    else if (arg === "--timeout") options.timeoutMs = Math.max(0, Number(argv[++i]) || 0) * 1000;
    else if (arg.startsWith("--timeout=")) options.timeoutMs = Math.max(0, Number(arg.slice(10)) || 0) * 1000;
    else if (arg === "--public") options.visibility = "public";
    else if (arg === "--private") options.visibility = "private";
    else if (arg === "--force") options.force = true;
    else if (arg === "--dry-run" || arg === "--plan") options.dryRun = true;
    else if (arg === "--no-wait") options.noWait = true;
    else if (arg === "--verbose" || arg === "-v") options.verbose = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node showcase/deploy.mjs [--repo NAME]... [--limit N] [--max N] [--dry-run] [--force] [--public|--private] [--no-wait] [--timeout SECONDS] [--verbose]"
      );
      process.exit(0);
    }
  }
  return options;
}

const nowIso = () => new Date().toISOString();

/** Manifest types that can possibly contain a Python app. */
const INSPECTABLE_TYPES = new Set(["ml_app", "python", "container", "notebook"]);

/* ── analysis ────────────────────────────────────────────────────────── */

function pickRequirementsPath(paths) {
  return (
    paths.find((p) => p.toLowerCase() === "requirements.txt") ??
    paths.find((p) => /^requirements[^/]*\.txt$/i.test(p)) ??
    null
  );
}

async function collectEntryFiles(owner, repo, ref, paths) {
  const candidates = rankEntryPaths(paths).slice(0, 12);
  const files = await mapPool(candidates, 4, async (filePath) => {
    const text = await rawFile(owner, repo, ref, filePath);
    return { path: filePath, text: text && text.length <= 200_000 ? text : null };
  });
  return files.filter((file) => file.text);
}

async function inspect(repo) {
  const headSha = await latestCommitSha(repo.owner, repo.name, repo.defaultBranch);
  if (!headSha) throw new Error("no_commits");

  const ref = headSha;
  const tree = await readTree(repo.owner, repo.name, ref);
  const requirementsPath = pickRequirementsPath(tree.paths);
  const requirements = requirementsPath ? await rawFile(repo.owner, repo.name, ref, requirementsPath) : null;
  const pyproject = tree.paths.some((p) => p.toLowerCase() === "pyproject.toml")
    ? await rawFile(repo.owner, repo.name, ref, "pyproject.toml")
    : null;
  const entryFiles = await collectEntryFiles(repo.owner, repo.name, ref, tree.paths);

  const verdict = analyzeRepo({
    repo: { sizeKb: repo.sizeKb },
    paths: tree.paths,
    requirements,
    pyproject,
    entryFiles,
  });

  return { headSha, tree, requirements, verdict, entryFiles };
}

/* ── deployment ──────────────────────────────────────────────────────── */

function createEntry(repo, headSha, verdict, extra = {}) {
  return {
    repo: repo.name,
    owner: repo.owner,
    repo_url: repo.url,
    pushed_at: repo.pushedAt,
    commit_sha: headSha ?? null,
    space_id: null,
    space_url: null,
    app_url: null,
    visibility: null,
    sdk: verdict?.sdk ?? null,
    framework: verdict?.framework ?? null,
    entrypoint: verdict?.entrypoint ?? null,
    status: "blocked",
    attempts: 0,
    blockers: verdict?.blockers ?? [],
    warnings: verdict?.warnings ?? [],
    checks: verdict?.checks ?? {},
    created_at: nowIso(),
    updated_at: nowIso(),
    last_error: null,
    ...extra,
  };
}

/** Decide the final status of a Space that finished building. */
async function verifySpace({ id, token, visibility, entry }) {
  const state = await getSpaceState(id, token).catch(() => null);
  if (!state) {
    return { status: "building", app_url: null, last_error: "state_unavailable" };
  }

  entry.space_id = id;
  entry.space_url = `https://huggingface.co/spaces/${id}`;

  if (state.stage === "RUNNING") {
    const appUrl = spaceAppUrl({ subdomain: state.subdomain, id });
    entry.app_url = appUrl;
    // A private Space is only reachable by the owner, so there is nothing to
    // smoke-test from CI — and nothing public to link.
    if (visibility === "private") {
      return { status: "running", app_url: appUrl, last_error: null };
    }
    const smoke = await smokeCheck(appUrl);
    if (smoke.ok) {
      return {
        status: "published",
        app_url: appUrl,
        last_error: null,
      };
    }
    return { status: "failed", app_url: null, last_error: `smoke_${smoke.reason}` };
  }

  if (state.stage && /ERROR|CONFIG_ERROR|NO_APP_FILE/.test(state.stage)) {
    return { status: "failed", app_url: null, last_error: state.error ?? state.stage };
  }

  return { status: "building", app_url: null, last_error: null };
}

async function deployRepo({ repo, inspected, options, token, identity, namespace, ledgerEntry, log }) {
  const { headSha, requirements, verdict } = inspected;
  const id = spaceId(namespace ?? identity.name, repo.name);
  const sdk = verdict.sdk;
  const hardware = sdk === "gradio" && !identity.isPro ? "zero-a10g" : undefined;

  log(`deploying ${id} (${sdk}${hardware ? `, ${hardware}` : ""}, ${verdict.framework})`);

  const space = await ensureSpace({
    id,
    token,
    sdk,
    hardware,
    visibility: options.visibility,
  });

  const directory = clonePath(repo.owner, repo.name);
  await checkoutRepo({
    owner: repo.owner,
    name: repo.name,
    branch: repo.defaultBranch,
    destination: directory,
  });

  try {
    const { files, totalBytes, skipped } = collectUploadFiles(directory);
    const generated = buildSpaceFiles({
      repo,
      verdict,
      requirementsText: requirements ?? buildRequirements(verdict),
      readmeText: inspected.readmeText,
      license: null,
      commitSha: headSha,
    });

    log(
      `uploading ${files.length + generated.length} files (${(totalBytes / 1024 / 1024).toFixed(1)} MB)` +
        (skipped.length ? `, skipped ${skipped.length}` : "")
    );

    await pushSpaceFiles({
      id,
      token,
      files: [...files, ...generated],
      title: `Deploy ${repo.name} @ ${headSha.slice(0, 7)}`,
    });

    const entry = {
      ...ledgerEntry,
      space_id: id,
      space_url: `https://huggingface.co/spaces/${id}`,
      visibility: options.visibility,
      app_url: null,
      status: "building",
      attempts: ledgerEntry.attempts + 1,
      last_error: null,
      uploaded_bytes: totalBytes,
      created: space.created,
    };

    const state = options.noWait
      ? null
      : await waitForSpace({
          id,
          token,
          timeoutMs: options.timeoutMs,
          onTick: (tick) => log(`  build: ${tick.stage}`),
        });

    if (state) {
      const result = await verifySpace({
        id,
        token,
        visibility: options.visibility,
        entry,
      });
      Object.assign(entry, result);
    }

    return entry;
  } finally {
    // The checkout is only needed for the upload; the tree cache stays.
    rmSync(directory, { recursive: true, force: true });
  }
}

/* ── main ────────────────────────────────────────────────────────────── */

async function main() {
  const options = parseArgs(process.argv.slice(2));
  loadEnv();

  const token = hfToken();
  const user = githubUsername();
  let planOnly = options.dryRun || !token;

  if (!planOnly) {
    console.log(`Hugging Face token: present (${token.length} chars)`);
  } else if (options.dryRun) {
    console.log("Dry run: no Space will be created or modified.");
  } else {
    console.log("! HF_TOKEN is not set — running in plan mode (nothing is deployed).");
    console.log("  Create a write token at https://huggingface.co/settings/tokens");
  }

  let identity = null;
  if (!planOnly) {
    try {
      identity = await hfIdentity(token);
      console.log(
        `Authenticated as @${identity.name}${identity.isPro ? " (PRO — Docker Spaces allowed)" : " (free — Gradio only, 2 Spaces)"}`
      );
    } catch (error) {
      console.error(`! Hugging Face rejected the token: ${error.message}`);
      console.log("  Running in plan mode instead.");
      identity = null;
      planOnly = true;
    }
  }

  const namespace = hfNamespace() ?? identity?.name ?? null;

  const manifestIndex = indexByRepo(readManifest());
  const hostedIndexByName = hostedIndex(readHosted());
  const ledger = readDeployments() ?? emptyDeployments();
  const ledgerIndex = indexDeployments(ledger);
  const previousJson = JSON.stringify([...ledgerIndex.values()].sort((a, b) => a.repo.localeCompare(b.repo)));

  let repos = await listPublicRepos(user);
  if (options.repos.length) {
    const wanted = new Set(options.repos.map((name) => name.toLowerCase()));
    repos = repos.filter((repo) => wanted.has(repo.name.toLowerCase()));
  }
  if (Number.isFinite(options.limit)) repos = repos.slice(0, options.limit);

  // Cheap prefilter: only repositories that could contain a Python app. New
  // repositories (absent from the manifest) are always inspected, and --force
  // bypasses the prefilter entirely so a manual re-check is exhaustive.
  const candidates = options.force
    ? repos
    : repos.filter((repo) => {
        const entry = manifestIndex.get(repo.name);
        return !entry || INSPECTABLE_TYPES.has(entry.type);
      });

  let spaces = [];
  if (identity) {
    spaces = await listOwnedSpaces(identity.name, token).catch(() => []);
  }
  const zeroGpuBudget = hfSpaceBudget() ?? (identity?.isPro ? 10 : 2);
  let zeroGpuUsed = spaces.filter(
    (space) => space.sdk === "gradio" || space.runtime?.hardware?.requested === "zero-a10g"
  ).length;

  console.log(
    `Repositories: ${repos.length} (${candidates.length} inspectable), ` +
      `existing Spaces: ${spaces.length} (${zeroGpuUsed}/${zeroGpuBudget} ZeroGPU)`
  );
  console.log(`Will deploy at most ${options.max} new Space(s) this run.\n`);

  let deployed = 0;
  let inspectedCount = 0;
  let hostedElsewhere = 0;
  let limitReached = false;

  for (const repo of candidates) {
    const log = (message) => {
      if (options.verbose || !message.startsWith("  ")) console.log(`[${repo.name}] ${message}`);
    };

    const prior = ledgerIndex.get(repo.name);

    // A demo the owner already hosts (Streamlit Community Cloud, …) solves this
    // repository's "no live demo" problem, so there is nothing to build here.
    const hosted = hostedIndexByName.get(repo.name);
    if (hosted) {
      hostedElsewhere++;
      if (options.verbose) log(`hosted elsewhere (${hosted.provider}): ${hosted.url}`);
      continue;
    }

    // Resume a build that was still running last time instead of re-uploading.
    if (!options.force && prior && prior.pushed_at === repo.pushedAt && prior.status === "building") {
      if (!identity || !prior.space_id) continue;
      const result = await verifySpace({
        id: prior.space_id,
        token,
        visibility: prior.visibility ?? options.visibility,
        entry: prior,
      });
      const updated = { ...prior, ...result, updated_at: nowIso() };
      ledger.deployments = upsertDeployment(ledger.deployments, updated);
      ledgerIndex.set(repo.name, updated);
      console.log(`[${repo.name}] resumed -> ${updated.status}`);
      continue;
    }

    // Skip work that is already recorded and still valid before spending time
    // on anything else. Unchanged repositories cost zero API calls — but a
    // blocker that depends on the account (plan, Space budget) must be
    // re-evaluated, otherwise a PRO upgrade would never take effect.
    if (!options.force && prior && prior.pushed_at === repo.pushedAt) {
      const retryable =
        prior.status === "failed" ||
        (prior.status === "blocked" && isRetryableBlocked(prior.blockers));
      if (!retryable) {
        if (options.verbose) log(`unchanged (${prior.status})`);
        continue;
      }
    }

    if (limitReached) continue;

    inspectedCount++;
    let inspected;
    try {
      inspected = await inspect(repo);
    } catch (error) {
      const entry = createEntry(repo, null, null, {
        status: "failed",
        attempts: (prior?.attempts ?? 0) + 1,
        last_error: error.message,
      });
      ledger.deployments = upsertDeployment(ledger.deployments, entry);
      ledgerIndex.set(repo.name, entry);
      console.error(`[${repo.name}] inspection failed: ${error.message}`);
      continue;
    }

    const { verdict, headSha } = inspected;
    inspected.readmeText = (await getReadme(repo.owner, repo.name, headSha).catch(() => null))?.text ?? null;
    const base = createEntry(repo, headSha, verdict, {
      attempts: (prior?.attempts ?? 0) + 1,
    });

    log(
      `framework=${verdict.framework ?? "none"} deployable=${verdict.deployable}` +
        (verdict.blockers.length ? ` blockers=${verdict.blockers.map((b) => b.code).join(",")}` : "")
    );

    if (!verdict.deployable) {
      ledger.deployments = upsertDeployment(ledger.deployments, base);
      ledgerIndex.set(repo.name, base);
      continue;
    }

    const decision = decideDeployment({
      verdict,
      identity,
      zeroGpuUsed,
      zeroGpuBudget,
    });

    if (decision.action === "block") {
      const entry = { ...base, blockers: decision.blockers };
      ledger.deployments = upsertDeployment(ledger.deployments, entry);
      ledgerIndex.set(repo.name, entry);
      const codes = decision.blockers.map((blocker) => blocker.code).join(",");
      log(`blocked: ${codes}`);
      continue;
    }

    if (decision.action === "plan") {
      const entry = { ...base, blockers: decision.blockers };
      ledger.deployments = upsertDeployment(ledger.deployments, entry);
      ledgerIndex.set(repo.name, entry);
      continue;
    }

    try {
      const entry = await deployRepo({
        repo,
        inspected,
        options,
        token,
        identity,
        namespace,
        ledgerEntry: base,
        log,
      });
      ledger.deployments = upsertDeployment(ledger.deployments, entry);
      ledgerIndex.set(repo.name, entry);
      if (entry.status === "building" || entry.status === "published" || entry.status === "running") {
        deployed++;
        if (verdict.sdk === "gradio") zeroGpuUsed++;
        if (deployed >= options.max) limitReached = true;
      }
      console.log(`[${repo.name}] -> ${entry.status}${entry.app_url ? ` ${entry.app_url}` : ""}`);
    } catch (error) {
      const entry = {
        ...base,
        status: "failed",
        last_error: error.message,
      };
      ledger.deployments = upsertDeployment(ledger.deployments, entry);
      ledgerIndex.set(repo.name, entry);
      console.error(`[${repo.name}] deploy failed: ${error.message}`);
      if (error instanceof Error && error.stack) console.error(error.stack.split("\n").slice(1, 3).join("\n"));
    }
  }

  // Persist only when a decision actually changed.
  const nextJson = JSON.stringify(
    [...ledgerIndex.values()].sort((a, b) => a.repo.localeCompare(b.repo))
  );
  const changed = nextJson !== previousJson;

  if (planOnly) {
    console.log("\nPlan mode: ledger not written.");
  } else if (changed) {
    const written = writeDeployments({ ...ledger, generated_at: nowIso() });
    console.log(`\nDeployments written: ${written.deployments.length}`);
  } else {
    console.log("\nNo deployment decision changed; ledger left untouched.");
  }

  const stats = deploymentStats({ deployments: [...ledgerIndex.values()] });
  console.log(
    `Statuses: ${stats.published} published, ${stats.building} building, ${stats.running} private, ` +
      `${stats.blocked} blocked, ${stats.failed} failed (inspected ${inspectedCount} this run` +
      `${hostedElsewhere ? `, ${hostedElsewhere} hosted elsewhere` : ""})`
  );

  // Repositories that need a host, not a code change: a Streamlit app is a
  // Docker Space on Hugging Face, which the free plan cannot create.
  const needsHost = [...ledgerIndex.values()].filter(
    (entry) =>
      entry.status === "blocked" &&
      (entry.blockers ?? []).some((blocker) => blocker.code === "paid_plan_required") &&
      !hostedIndexByName.has(entry.repo)
  );
  if (needsHost.length) {
    console.log(
      `\n${needsHost.length} app(s) would deploy fine but Hugging Face charges for the Docker Space they need.\n` +
        "Streamlit Community Cloud hosts them for free (no card). Deploy once at\n" +
        "https://share.streamlit.io, then record the URL so the pipeline links and screenshots it:\n" +
        `  npm run showcase:hosted claim --repo ${needsHost[0].repo} --url https://<app>.streamlit.app`
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
