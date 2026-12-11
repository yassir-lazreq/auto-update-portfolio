/**
 * GitHub REST helpers used by discovery + fingerprinting.
 *
 * Public repositories only. The token is read-only and never printed.
 */
import { githubToken, githubUsername } from "./env.mjs";

const API = "https://api.github.com";
const RAW = "https://raw.githubusercontent.com";

function headers(extra = {}) {
  const token = githubToken();
  return {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": `${githubUsername()}-showcase`,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

export class GitHubError extends Error {
  constructor(status, path, body) {
    super(`GitHub ${status} ${path}`);
    this.status = status;
    this.path = path;
    this.body = body;
  }
}

export async function gh(path, { method = "GET", accept, allow404 = false } = {}) {
  const url = path.startsWith("http") ? path : `${API}${path}`;
  let lastError = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, {
      method,
      headers: headers(accept ? { Accept: accept } : {}),
    });

    if (res.status === 404 && allow404) return { ok: false, status: 404, data: null };
    if (res.ok) {
      const text = await res.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = text;
      }
      return { ok: true, status: res.status, data, headers: res.headers };
    }

    const retryable = res.status === 429 || res.status >= 500 || res.status === 403;
    const body = await res.text().catch(() => "");
    lastError = new GitHubError(res.status, path, body.slice(0, 300));
    if (!retryable || attempt === 2) throw lastError;

    const retryAfter = Number(res.headers.get("retry-after") || 0) * 1000;
    const delay = Math.min(Math.max(1000 * 2 ** attempt, retryAfter), 8000);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }

  throw lastError ?? new Error(`GitHub request failed: ${path}`);
}

/** All owned public repos, newest activity first. */
export async function listPublicRepos(user = githubUsername()) {
  const repos = [];
  for (let page = 1; page <= 5; page++) {
    const { data } = await gh(
      `/users/${encodeURIComponent(user)}/repos?type=owner&sort=updated&per_page=100&page=${page}`
    );
    if (!Array.isArray(data) || data.length === 0) break;
    for (const repo of data) {
      if (repo.private || repo.disabled || repo.fork || repo.archived) continue;
      if (!repo.default_branch) continue;
      if (!repo.size || repo.size <= 0) continue;
      repos.push({
        name: repo.name,
        owner: repo.owner?.login ?? user,
        description: repo.description ?? null,
        homepage: repo.homepage?.trim() || null,
        url: repo.html_url,
        defaultBranch: repo.default_branch,
        pushedAt: repo.pushed_at,
        createdAt: repo.created_at,
        language: repo.language ?? null,
        topics: repo.topics ?? [],
        sizeKb: repo.size,
        stars: repo.stargazers_count ?? 0,
      });
    }
    if (data.length < 100) break;
  }
  return repos;
}

/** Latest commit SHA for a branch (cheap fingerprint source). */
export async function latestCommitSha(owner, repo, branch) {
  const { data } = await gh(
    `/repos/${owner}/${repo}/commits/${encodeURIComponent(branch)}?per_page=1`,
    { allow404: true }
  );
  if (!data) return null;
  return data.sha ?? null;
}

/**
 * README text + blob SHA. Returns null when the repo has no README.
 * `download_url` points at raw.githubusercontent.com.
 */
export async function getReadme(owner, repo, ref) {
  const suffix = ref ? `?ref=${encodeURIComponent(ref)}` : "";
  const { ok, data } = await gh(`/repos/${owner}/${repo}/readme${suffix}`, {
    accept: "application/vnd.github+json",
    allow404: true,
  });
  if (!ok || !data) return null;

  let text = null;
  if (typeof data.content === "string" && data.content.length > 0) {
    text = Buffer.from(data.content, "base64").toString("utf8");
  } else if (data.download_url) {
    try {
      const res = await fetch(data.download_url, { headers: { "User-Agent": "showcase-pipeline" } });
      if (res.ok) text = await res.text();
    } catch {
      text = null;
    }
  }

  return {
    sha: data.sha ?? null,
    path: data.path ?? "README.md",
    downloadUrl: data.download_url ?? null,
    text,
  };
}

/** Reduced file list for classification (paths only, cached by caller). */
export async function getRepoTree(owner, repo, ref) {
  const { ok, data } = await gh(
    `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
    { allow404: true }
  );
  if (!ok || !data) return { truncated: false, paths: [] };
  const paths = Array.isArray(data.tree)
    ? data.tree.filter((node) => node.type === "blob").map((node) => node.path)
    : [];
  return { truncated: Boolean(data.truncated), paths };
}

/** Raw file text at a specific ref (no API quota, public repos only). */
export async function rawFile(owner, repo, ref, filePath) {
  const url = `${RAW}/${owner}/${repo}/${encodeURIComponent(ref)}/${filePath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "showcase-pipeline" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}
