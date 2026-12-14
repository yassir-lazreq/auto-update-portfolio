#!/usr/bin/env node
/**
 * Record and check demos hosted outside the pipeline.
 *
 * Free Hugging Face accounts cannot create Docker Spaces, and Streamlit apps are
 * Docker Spaces — but Streamlit Community Cloud hosts public Streamlit apps for
 * free and rebuilds them on every push. It has no API to create an app, so this
 * is the one step a human does once per repository:
 *
 *   1. npm run showcase:hosted claim --repo <name> --url https://<app>.streamlit.app
 *   2. the capture pipeline links + screenshots it, and the deployer stops
 *      trying to build a Space for that repository
 *
 * Usage:
 *   node showcase/hosted.mjs                    # list claims and their state
 *   node showcase/hosted.mjs claim --repo NAME --url URL [--provider P] [--force]
 *   node showcase/hosted.mjs verify [--repo NAME]
 *   node showcase/hosted.mjs remove --repo NAME
 */
import { emptyHosted, probeHostedApp, PROVIDERS, readHosted, removeHosted, upsertHosted, validateHostedUrl, writeHosted } from "./lib/hosted.mjs";
import { readDeployments } from "./lib/deployments.mjs";
import { readManifest } from "./lib/manifest.mjs";
import { loadEnv } from "./lib/env.mjs";

const nowIso = () => new Date().toISOString();

function parseArgs(argv) {
  const options = { command: "list", repo: null, url: null, provider: null, force: false };
  const commands = ["list", "verify", "claim", "remove"];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (commands.includes(arg)) options.command = arg;
    else if (arg === "--help" || arg === "-h") options.command = "help";
    else if (arg === "--force") options.force = true;
    else if (arg === "--repo") options.repo = argv[++i] ?? null;
    else if (arg === "--url") options.url = argv[++i] ?? null;
    else if (arg === "--provider") options.provider = argv[++i] ?? null;
    else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(1);
    }
  }
  return options;
}

function inferProvider(url) {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  for (const [name, spec] of Object.entries(PROVIDERS)) {
    if (!spec.suffix) continue;
    if (host === spec.suffix || host.endsWith(`.${spec.suffix}`)) return name;
  }
  return "custom";
}

/** The manifest is the list of repositories the pipeline knows about. */
function resolveRepo(name) {
  const manifest = readManifest();
  const repos = (manifest?.repos ?? []).map((entry) => entry.repo);
  if (!name) return { error: "missing --repo" };
  const exact = repos.find((repo) => repo.toLowerCase() === name.toLowerCase());
  if (exact) return { repo: exact };
  const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const near = repos.filter((repo) => normalize(repo).includes(normalize(name)));
  return {
    error:
      `"${name}" is not in data/showcase/manifest.json.` +
      (near.length ? ` Did you mean: ${near.slice(0, 5).join(", ")}?` : " Run the capture once or check the spelling."),
  };
}

function printClaims(hosted) {
  const apps = hosted?.apps ?? [];
  if (!apps.length) {
    console.log("No hosted demos recorded yet.");
    printBlockedCandidates();
    return;
  }
  console.log(`Hosted demos: ${apps.length} (${apps.filter((a) => a.state !== "dead").length} linked)\n`);
  for (const app of apps) {
    const provider = PROVIDERS[app.provider] ?? PROVIDERS.custom;
    console.log(
      `  ${app.state === "dead" ? "✗" : app.state === "asleep" ? "z" : "✓"} ${app.repo.padEnd(46)} ` +
        `${String(app.state).padEnd(7)} ${provider.label.padEnd(28)} ${app.url}`
    );
    if (app.state_changed_at) {
      console.log(`      ${app.state} since ${app.state_changed_at}${app.title ? ` — ${app.title}` : ""}`);
    }
  }
  const dead = apps.filter((app) => app.state === "dead");
  if (dead.length) {
    console.log("\nDead apps are not linked from the site. Remove one with:");
    console.log(`  npm run showcase:hosted remove --repo ${dead[0].repo}`);
  }
}

/** Repositories the deployer had to block because of the account plan. */
function printBlockedCandidates() {
  const ledger = readDeployments();
  const blocked = (ledger?.deployments ?? []).filter(
    (entry) => entry.status === "blocked" && (entry.blockers ?? []).some((b) => b.code === "paid_plan_required")
  );
  if (!blocked.length) return;
  console.log("\nReady to deploy, blocked by the Hugging Face free plan (Docker Space):");
  for (const entry of blocked) {
    console.log(`  ${entry.repo} (${entry.framework ?? "app"})`);
  }
  console.log(
    "\nFree alternative: deploy the app once at https://share.streamlit.io, then record it:\n" +
      `  npm run showcase:hosted claim --repo <name> --url https://<app>.streamlit.app`
  );
}

async function claim(options) {
  const resolved = resolveRepo(options.repo);
  if (resolved.error) {
    console.error(resolved.error);
    process.exit(1);
  }
  const repo = resolved.repo;

  if (!options.url) {
    console.error("Missing --url (the public URL the host gave you).");
    process.exit(1);
  }

  const provider = options.provider ?? inferProvider(options.url);
  const validation = validateHostedUrl(options.url, provider);
  if (!validation.ok) {
    console.error(`Rejected URL: ${validation.reason}`);
    process.exit(1);
  }

  console.log(`Checking ${validation.url} …`);
  const probe = await probeHostedApp(validation.url, { provider });
  const label = { live: "serving", asleep: "asleep (it will wake on the first visit)", dead: "not reachable" }[
    probe.state
  ];
  console.log(`  ${probe.state}: ${label}${probe.status ? ` (HTTP ${probe.status}, ${probe.ms} ms)` : ""}`);

  if (probe.state === "dead" && !options.force) {
    console.error("Refusing to record an app that does not answer. Fix the URL, or --force to record it anyway.");
    process.exit(1);
  }

  const hosted = readHosted() ?? emptyHosted();
  const previous = hosted.apps.find((app) => app.repo === repo);
  const entry = {
    repo,
    provider,
    url: validation.url,
    state: probe.state,
    title: probe.title || null,
    claimed_at: previous?.claimed_at ?? nowIso(),
    state_changed_at: previous?.state === probe.state ? previous.state_changed_at : nowIso(),
  };
  const written = writeHosted({
    ...hosted,
    generated_at: nowIso(),
    apps: upsertHosted(hosted.apps, entry),
  });

  console.log(
    `\nRecorded ${repo} -> ${entry.url} (${(PROVIDERS[provider] ?? PROVIDERS.custom).label}).\n` +
      `data/showcase/hosted.json now holds ${written.apps.length} hosted demo(s).`
  );
  console.log("\nNext:");
  console.log(`  node showcase/run.mjs --repos "${repo}"     # screenshot it now`);
  console.log("  or wait for the daily run, which links it and captures it automatically.");
}

async function verify(options) {
  const hosted = readHosted();
  if (!hosted?.apps?.length) {
    console.log("No hosted demos recorded — nothing to verify.");
    return;
  }
  const targets = options.repo
    ? hosted.apps.filter((app) => app.repo.toLowerCase() === options.repo.toLowerCase())
    : hosted.apps;
  if (!targets.length) {
    console.error(`No claim for "${options.repo}".`);
    process.exit(1);
  }

  const settled = await Promise.allSettled(
    targets.map((app) => probeHostedApp(app.url, { provider: app.provider }))
  );
  const probes = settled.map((result) =>
    result.status === "fulfilled" ? result.value : { state: "dead", status: 0, title: "" }
  );
  const changed = [];

  targets.forEach((app, index) => {
    const probe = probes[index];
    const moved = probe.state !== app.state;
    if (moved) changed.push(app.repo);
    console.log(
      `  ${probe.state.padEnd(7)} ${(moved ? `(was ${app.state})` : "").padEnd(12)} ${app.repo.padEnd(46)} ${app.url}`
    );
  });

  // A state that did not change is not a reason to rewrite the file: the daily
  // workflow commits `data/showcase`, and a timestamp-only diff would make it
  // commit (and redeploy) every single day.
  if (!changed.length) {
    console.log("\nNo state change; data/showcase/hosted.json left untouched.");
    return;
  }

  const apps = hosted.apps.map((app) => {
    const index = targets.findIndex((target) => target.repo === app.repo);
    if (index === -1) return app;
    const probe = probes[index];
    if (probe.state === app.state) return app;
    return {
      ...app,
      state: probe.state,
      title: probe.title || app.title || null,
      state_changed_at: nowIso(),
    };
  });

  const written = writeHosted({ ...hosted, generated_at: nowIso(), apps });
  const dead = written.apps.filter((app) => app.state === "dead").length;
  console.log(
    `\n${changed.length} change(s) written: ${changed.join(", ")}. ` +
      `${written.apps.length - dead} linkable, ${dead} dead.`
  );
}

function remove(options) {
  const hosted = readHosted();
  if (!hosted?.apps?.length) {
    console.log("No hosted demos recorded — nothing to remove.");
    return;
  }
  if (!options.repo) {
    console.error("Missing --repo.");
    process.exit(1);
  }
  const next = removeHosted(hosted.apps, options.repo);
  if (next.length === hosted.apps.length) {
    console.error(`No claim for "${options.repo}".`);
    process.exit(1);
  }
  const written = writeHosted({ ...hosted, generated_at: nowIso(), apps: next });
  console.log(`Removed ${options.repo}. ${written.apps.length} claim(s) left.`);
}

function help() {
  console.log(`Hosted demos (free hosts the pipeline cannot create itself)

  npm run showcase:hosted                          list claims
  npm run showcase:hosted claim --repo NAME --url https://app.streamlit.app
  npm run showcase:hosted verify [--repo NAME]     re-probe every claim
  npm run showcase:hosted remove --repo NAME

Providers: ${Object.keys(PROVIDERS).join(", ")}
The URL host must match the provider (e.g. *.streamlit.app).`);
}

loadEnv();
const options = parseArgs(process.argv.slice(2));

if (options.command === "help") help();
else if (options.command === "list") printClaims(readHosted());
else if (options.command === "claim") await claim(options);
else if (options.command === "verify") await verify(options);
else if (options.command === "remove") remove(options);
else {
  console.error(`Unknown command "${options.command}". Try --help.`);
  process.exit(1);
}
