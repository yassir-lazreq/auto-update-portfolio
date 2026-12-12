/**
 * Discovery sanity guard.
 *
 * A full run rewrites the manifest from whatever discovery returned and prunes
 * every asset it no longer references. If the token cannot see the account —
 * for example the workflow's built-in GITHUB_TOKEN, which only sees the
 * portfolio repository — discovery returns one repository, and accepting that
 * would delete 47 entries and every screenshot. Refusing is the safe answer;
 * `--allow-shrink` exists for a genuine mass deletion.
 */
export function coverageCheck({ discovered, previous, minCoverage = 0.6, allowShrink = false }) {
  if (allowShrink || previous <= 0) return { ok: true };
  if (discovered >= previous * minCoverage) return { ok: true };
  return {
    ok: false,
    reason:
      `discovery found ${discovered} repositories but the manifest has ${previous}. ` +
      "This usually means SHOWCASE_GITHUB_TOKEN is missing or cannot list the account. " +
      "Pass --allow-shrink if the drop is real.",
  };
}
