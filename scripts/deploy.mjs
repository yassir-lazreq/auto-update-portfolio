#!/usr/bin/env node
/**
 * Deploy this portfolio to Vercel using the REST API directly — no Vercel
 * CLI, no Git integration. The CLI's team-resolution bug (Northstar accounts,
 * "Cannot read properties of undefined (reading 'value')") is bypassed
 * entirely: this account type requires a team scope for API calls, so the
 * script reuses an existing team or creates a free Hobby one on first run.
 *
 * Because the script uploads the working directory, the git-ignored
 * `private/` folder is included in the build — the static pages are
 * prerendered with the real personal data, exactly like a local build.
 *
 * Usage:
 *   $env:VERCEL_TOKEN = "<token from vercel.com/account/tokens>"
 *   npm run deploy -- --env NEXT_PUBLIC_SITE_URL=https://yassir.dev --env ADMIN_PASSWORD=...
 *   npm run deploy -- --dry-run          # list files without uploading
 *   npm run deploy -- --target preview   # create a preview deployment
 *
 * Env vars for the build come from the project settings in the dashboard
 * (they persist across deployments). The token is read from `VERCEL_TOKEN`
 * (process environment or the git-ignored `.env.local`) and is never printed
 * or written by this script.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://api.vercel.com";

/**
 * Load `.env.local` / `.env` so VERCEL_TOKEN can be stored once instead of
 * being re-exported in every terminal. Real process env always wins.
 */
for (const file of [".env.local", ".env"]) {
  const envPath = path.join(root, file);
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    const [, key, raw] = match;
    if (process.env[key] !== undefined) continue;
    let value = raw.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

/**
 * Files/folders that must not be uploaded. private/ is deliberately NOT here
 * (the build needs the real profile data). docs/ is excluded because it holds
 * personal documents such as the CV — keep it that way.
 */
const IGNORE = [
  ".git",
  ".hg",
  ".svn",
  ".next",
  ".vercel",
  ".now",
  ".cache",
  "node_modules",
  "data/.cache",
  "docs",
  ".env.local",
  ".env.*.local",
  "npm-debug.log",
  "yarn-error.log",
  "pnpm-debug.log",
  ".DS_Store",
  "Thumbs.db",
  ".gitignore",
  ".npmignore",
  ".dockerignore",
  ".vercelignore",
  "coverage",
  "*.tsbuildinfo",
  "next-env.d.ts",
  "*.pem",
];

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function isIgnored(relPosix) {
  if (/\.log$/.test(relPosix)) return true;
  if (/^\.env\..*\.local$/.test(relPosix)) return true;
  const first = relPosix.split("/")[0];
  for (const rule of IGNORE) {
    if (rule.startsWith("*.") && relPosix.endsWith(rule.slice(1))) return true;
    if (relPosix === rule || relPosix.startsWith(rule + "/")) return true;
    if (first === rule) return true;
  }
  return false;
}

function collectFiles() {
  const out = [];
  const walk = (abs) => {
    const entries = readdirSync(abs);
    for (const name of entries) {
      const child = path.join(abs, name);
      const relChild = toPosix(path.relative(root, child));
      if (isIgnored(relChild)) continue;
      const st = statSync(child);
      if (st.isDirectory()) walk(child);
      else out.push({ file: relChild, abs: child, size: st.size });
    }
  };
  if (!existsSync(root)) throw new Error(`Project root not found: ${root}`);
  walk(root);
  return out;
}

function sha1(buffer) {
  return createHash("sha1").update(buffer).digest("hex");
}

const TEXT_EXTENSIONS = /\.(json|md|txt|ya?ml|toml|csv)$/i;

/**
 * Encode `private/` as one base64 JSON bundle for the `PRIVATE_CONFIG_BUNDLE`
 * environment variable. Text files are stored as strings, binaries as
 * `{ base64 }`, so the loader can rebuild the exact folder on the server.
 *
 * This is what makes a Git-triggered deployment — which never contains the
 * git-ignored private folder — render the real site instead of the placeholder
 * identity with an empty project list.
 */
function buildPrivateBundle() {
  const dir = path.join(root, "private");
  if (!existsSync(dir)) return null;

  const entries = {};
  const walk = (abs, prefix = "") => {
    for (const name of readdirSync(abs)) {
      const child = path.join(abs, name);
      const relative = prefix ? `${prefix}/${name}` : name;
      const st = statSync(child);
      if (st.isDirectory()) walk(child, relative);
      else if (st.isFile()) {
        entries[relative] = TEXT_EXTENSIONS.test(name)
          ? readFileSync(child, "utf-8")
          : { base64: readFileSync(child).toString("base64") };
      }
    }
  };
  walk(dir);

  const encoded = Buffer.from(JSON.stringify(entries), "utf8").toString("base64");
  const kb = encoded.length / 1024;
  console.log(`Private config bundle: ${Object.keys(entries).length} file(s), ${kb.toFixed(1)} KB`);
  if (kb > 60) {
    console.warn("  ! Close to Vercel's 64 KB environment-variable limit; move large binaries out of private/.");
  }
  return encoded;
}

async function api(token, pathname, { method = "GET", body, headers: extraHeaders = {} } = {}, teamId) {
  const headers = { Authorization: `Bearer ${token}`, ...extraHeaders };
  let payload = body;
  if (body && typeof body !== "string" && !Buffer.isBuffer(body)) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  if (teamId) {
    pathname += (pathname.includes("?") ? "&" : "?") + `teamId=${encodeURIComponent(teamId)}`;
  }
  const res = await fetch(API + pathname, { method, headers, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON response */
  }
  if (!res.ok) {
    const detail = json?.error?.message || json?.error?.code || text.slice(0, 200);
    throw new Error(`Vercel API ${res.status} ${method} ${pathname}: ${detail}`);
  }
  return json;
}

/**
 * Vercel's current account type requires a team scope for API calls, but a
 * Hobby (free) team is enough. The team can be pinned with `--team <id|slug>` or
 * `VERCEL_TEAM_ID`, which also keeps the script from ever trying to create one:
 * creating a team needs a re-authenticated token, and a flaky team listing used
 * to end in a confusing "Could not create a team: Not authorized" failure.
 */
async function resolveTeamId(token, preferred) {
  let teams = [];
  try {
    const res = await api(token, "/v2/teams");
    teams = res?.teams ?? [];
  } catch (err) {
    // A token created inside a team cannot list teams (403). That is fine when
    // the scope is pinned, and it is the only way to deploy in that case.
    if (!preferred) {
      console.warn(`  ! Could not list teams (${err.message})`);
    }
  }

  if (preferred) {
    const match = teams.find((team) => team.id === preferred || team.slug === preferred);
    if (match) {
      console.log(`Using team @${match.slug}`);
      return match.id;
    }
    console.log(`Using configured team ${preferred}`);
    return preferred;
  }

  if (teams.length) {
    const team = teams[0];
    console.log(`Using team @${team.slug}`);
    return team.id;
  }
  for (let i = 1; i <= 10; i++) {
    const slug = i === 1 ? "portfolio-yassir" : `portfolio-yassir-${i}`;
    try {
      const created = await api(token, "/v2/teams", { method: "POST", body: { slug, name: "Portfolio" } });
      console.log(`Created free team @${slug} (required by the API for this account type)`);
      return created.id;
    } catch (err) {
      if (i === 10) {
        throw new Error(
          `Could not create a team: ${err.message}\n` +
            "Pass --team <id|slug>, or set VERCEL_TEAM_ID, to deploy into an existing team."
        );
      }
    }
  }
}

/**
 * Vercel's env endpoint only exists once the project does. On a first deploy the
 * project does not exist yet, so every `--env` upsert would 404 and the build
 * would ship without GITHUB_TOKEN / AI keys. Create it up front.
 */
async function ensureProject(token, name, teamId) {
  try {
    await api(token, `/v9/projects/${encodeURIComponent(name)}`, {}, teamId);
  } catch (err) {
    if (!/ 404 /.test(err.message)) throw err;
    await api(token, "/v10/projects", { method: "POST", body: { name, framework: "nextjs" } }, teamId);
    console.log(`Created project ${name}`);
  }
}

function printUsage() {
  console.log(`
deploy.mjs — deploy the portfolio to Vercel via the REST API (no CLI).

Usage:
  node scripts/deploy.mjs [--dry-run] [--project <name>] [--target production|preview]
                          [--alias <domain>] [--env KEY=VALUE] ...

Requires: VERCEL_TOKEN  (create at https://vercel.com/account/tokens, scope: create deployments -> skip, full is fine too)

Options:
  --dry-run        list files that would be uploaded and exit
  --project <name> project name (default: 'portfolio-yassir')
  --target <name>  deployment target (default: production)
  --team <id|slug> team scope to deploy into (default: first team, or $VERCEL_TEAM_ID)
  --alias <domain> readable domain to point at this build (default:
                   'portfolio-yassir-seven.vercel.app'; pass an empty string to skip)
  --env K=V        upsert an environment variable (repeatable; encrypted)
`);
}

function parseArgs(argv) {
  const args = {
    dryRun: false,
    project: "portfolio-yassir",
    target: "production",
    alias: "portfolio-yassir-seven.vercel.app",
    team: process.env.VERCEL_TEAM_ID ?? "",
    env: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") args.dryRun = true;
    else if (a === "--help" || a === "-h") { printUsage(); process.exit(0); }
    else if (a === "--project") args.project = argv[++i];
    else if (a === "--target") args.target = argv[++i];
    else if (a === "--team") args.team = argv[++i];
    else if (a === "--alias") args.alias = argv[++i];
    else if (a === "--env") {
      const pair = argv[++i];
      const idx = pair.indexOf("=");
      if (idx < 0) throw new Error(`--env expects KEY=VALUE, got: ${pair}`);
      args.env.push({ key: pair.slice(0, idx), value: pair.slice(idx + 1) });
    } else {
      throw new Error(`Unknown argument: ${a} (run with --help)`);
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  const files = collectFiles(root);
  const totalBytes = files.reduce((s, f) => s + f.size, 0);
  console.log(`Uploading ${files.length} files (${(totalBytes / 1024 / 1024).toFixed(1)} MB)`);

  if (args.dryRun) {
    for (const f of files) console.log(`  ${f.file}`);
    console.log("\nDry run only — nothing was uploaded.");
    return;
  }

  const token = process.env.VERCEL_TOKEN;
  if (!token) {
    console.error("VERCEL_TOKEN is not set. Create one at https://vercel.com/account/tokens and run via:");
    console.error('  $env:VERCEL_TOKEN = "..." ; then: npm run deploy');
    process.exit(1);
  }

  // A token created inside a team cannot read the personal account (404), which
  // is normal; only the team scope matters for everything that follows.
  let username = "team-scoped token";
  try {
    const user = await api(token, "/v2/user");
    username = user.user?.username ?? "unknown";
  } catch {
    /* expected for team-scoped tokens */
  }
  console.log(`Authenticated as @${username}`);
  const teamId = await resolveTeamId(token, args.team);
  await ensureProject(token, args.project, teamId);

  /**
   * Matrix: `--env` values plus the private-config bundle. Git-triggered
   * deployments have no private/ folder, so the bundle is what keeps them on
   * the real identity instead of the placeholder.
   */
  const envValues = [...args.env];
  const bundle = buildPrivateBundle();
  if (bundle) envValues.push({ key: "PRIVATE_CONFIG_BUNDLE", value: bundle });

  // Upsert requested env vars (production target). Vercel has no true upsert
  // here: if the name already exists we locate it, delete it (v8 endpoint) and
  // recreate it so the value is always the requested one.
  for (const { key, value } of envValues) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(key)) {
      console.warn(`Skipping env ${key}: name must be UPPER_SNAKE_CASE`);
      continue;
    }
    const body = { key, value, type: "encrypted", target: ["production"] };
    try {
      await api(token, `/v9/projects/${args.project}/env`, { method: "POST", body }, teamId);
      console.log(`env ${key} set.`);
      continue;
    } catch (err) {
      if (!/ENV_ALREADY_EXISTS|same Name and Environment/.test(err.message)) {
        console.warn(`env ${key} failed: ${err.message}`);
        continue;
      }
    }
    try {
      const list = await api(token, `/v9/projects/${args.project}/env?decrypt=false`, {}, teamId);
      const existing = (list?.envs ?? []).filter(
        (e) => e.key === key && (e.target ?? []).includes("production")
      );
      for (const e of existing) {
        await api(token, `/v8/projects/${args.project}/env/${e.id}`, { method: "DELETE" }, teamId);
      }
      await api(token, `/v9/projects/${args.project}/env`, { method: "POST", body }, teamId);
      console.log(`env ${key} updated.`);
    } catch (err) {
      console.warn(`env ${key} failed: ${err.message}`);
    }
  }

  // Upload files (digests are cached for the deployment manifest).
  for (const f of files) {
    const data = readFileSync(f.abs);
    const digest = sha1(data);
    await api(token, "/v2/files", {
      method: "POST",
      body: data,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/octet-stream",
        "Content-Length": String(f.size),
        "x-vercel-digest": digest,
      },
    }, teamId).catch((err) => {
      throw new Error(`Upload failed for ${f.file}: ${err.message}`);
    });
    f.sha = digest;
    console.log(`  ✓ ${f.file}`);
  }

  // Create deployment.
  const deployment = await api(token, "/v13/deployments", {
    method: "POST",
    body: {
      name: args.project,
      files: files.map((f) => ({ file: f.file, size: f.size, sha: f.sha })),
      projectSettings: { framework: "nextjs", buildCommand: "npm run build" },
      target: args.target === "production" ? "production" : undefined,
    },
  }, teamId);
  console.log(`Deployment created: ${deployment.id} → ${deployment.url}`);

  // Poll until it finishes (or give up after 20 min).
  const started = Date.now();
  let status = deployment.readyState ?? deployment.status ?? "created";
  while ((status = (await api(token, `/v13/deployments/${deployment.id}`, {}, teamId)).readyState ?? "unknown") === "QUEUED" || status === "BUILDING" || status === "INITIALIZING") {
    const elapsed = Math.round((Date.now() - started) / 1000);
    console.log(`… ${status} (${elapsed}s)`);
    if (elapsed > 20 * 60) { console.log("Still building — check https://vercel.com/dashboard."); return; }
    await new Promise((r) => setTimeout(r, 5000));
  }
  console.log(status === "READY" ? "✓ READY — https://" + deployment.url : `Status: ${status}`);

  // Point the stable readable domain at this build so the URL never changes.
  // Without this step Vercel keeps handing back a random <project>-<hash> URL.
  if (status === "READY" && args.alias) {
    try {
      const alias = await api(
        token,
        `/v2/deployments/${deployment.id}/aliases`,
        { method: "POST", body: { alias: args.alias } },
        teamId
      );
      console.log(`✓ ${alias.alias ?? args.alias} → this deployment`);
      console.log(`  Live: https://${args.alias}`);
    } catch (err) {
      console.warn(`Alias ${args.alias} failed: ${err.message}`);
      console.warn(`  The build is live at https://${deployment.url} but the readable URL was not updated.`);
    }
  }
}

main().catch((err) => {
  console.error(`\nDeploy failed: ${err.message}`);
  process.exit(1);
});