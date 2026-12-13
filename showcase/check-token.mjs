#!/usr/bin/env node
/**
 * Verifies the token the daily showcase run depends on.
 *
 * The workflow falls back to the built-in `GITHUB_TOKEN`, which only sees the
 * portfolio repository itself — a full run then looks like "47 repositories were
 * deleted". The capture script already refuses that case; this check makes the
 * cause obvious at push time instead of at 04:17 the next morning.
 *
 * Usage: node showcase/check-token.mjs [--min N]
 * Exits 0 when the token is missing (local/PR runs), 1 when it cannot see the
 * account, and prints what it found.
 */
import { githubToken, githubUsername, loadEnv } from "./lib/env.mjs";
import { listPublicRepos } from "./lib/github.mjs";

loadEnv();

const minArg = process.argv.indexOf("--min");
const min = minArg > -1 ? Number(process.argv[minArg + 1]) : 5;

const token = githubToken();
if (!token) {
  console.log("No SHOWCASE_GITHUB_TOKEN / GITHUB_TOKEN set — skipping the token check.");
  process.exit(0);
}

const user = githubUsername();
try {
  const repos = await listPublicRepos(user);
  console.log(`Token sees ${repos.length} public repositories for @${user}.`);
  if (repos.length < min) {
    console.error(
      `Expected at least ${min}. This token cannot list the account, so the daily ` +
        "showcase run would stop (or hide every project). Use a read-only token with " +
        "access to your repositories."
    );
    process.exit(1);
  }
} catch (error) {
  console.error(`Token check failed: ${error.message}`);
  process.exit(1);
}
