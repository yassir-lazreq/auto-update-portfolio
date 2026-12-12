/**
 * Remote repository tree, cached by (owner, repo, ref).
 *
 * Both the capture pipeline and the deployer classify repositories, and each
 * run would otherwise spend one GitHub API call per repository. The cache lives
 * under `data/.cache/` and is git-ignored.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CACHE_DIR } from "./env.mjs";
import { getRepoTree } from "./github.mjs";

function cacheFile(owner, repo, ref) {
  return path.join(CACHE_DIR, "trees", `${owner}-${repo}-${ref.slice(0, 12)}.json`);
}

export async function readTree(owner, repo, ref) {
  const file = cacheFile(owner, repo, ref);
  if (existsSync(file)) {
    try {
      return JSON.parse(readFileSync(file, "utf8"));
    } catch {
      // fall through to a fresh fetch
    }
  }

  const tree = await getRepoTree(owner, repo, ref);
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(tree), "utf8");
  } catch {
    // cache is best-effort
  }
  return tree;
}
