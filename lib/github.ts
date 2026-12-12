import { unstable_cache } from "next/cache";
import { getProfile } from "@/lib/config";

const githubUsername = getProfile().githubUsername;
import { fileCacheGet, fileCacheSet } from "@/lib/file-cache";
import { extractOgImage } from "@/lib/og-image";
import type { Contributor, Release } from "@/lib/types";

const API = "https://api.github.com";
const GITHUB_GRAPHQL = "https://api.github.com/graphql";

export function hasToken() {
  return Boolean(process.env.GITHUB_TOKEN);
}

function baseHeaders(): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": `${githubUsername}-portfolio`,
    ...(process.env.GITHUB_TOKEN
      ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
      : {}),
  };
}

/**
 * GET helper with retry + exponential backoff for transient failures
 * (429 rate limit, 5xx). Honors Retry-After (capped) when present.
 * Returns the raw Response so callers can inspect status (e.g. 304).
 */
export async function githubFetchRaw(path: string, init?: RequestInit): Promise<Response> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${API}${path}`, {
      headers: { ...baseHeaders(), ...(init?.headers as Record<string, string> | undefined) },
      cache: "no-store",
      ...init,
    });
    if (res.status === 404) throw new Error(`GitHub 404: ${path}`);
    if (res.status === 304) return res;
    // 403 is GitHub's rate-limit/forbidden response — retrying cannot help
    // within the window, so treat it as final. 429/5xx are transient.
    const retryable = res.status === 429 || res.status >= 500;
    if (!res.ok && retryable && attempt < 2) {
      lastError = new Error(`GitHub ${res.status}: ${path}`);
      const retryAfterMs = Number(res.headers.get("retry-after")) * 1000;
      const delay = Math.min(Math.max(1000 * 2 ** attempt, retryAfterMs || 0), 5000);
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }
    if (!res.ok) throw new Error(`GitHub ${res.status}: ${path}`);
    return res;
  }
  throw lastError ?? new Error(`GitHub fetch failed: ${path}`);
}

export async function githubFetch<T>(path: string): Promise<T> {
  const res = await githubFetchRaw(path);
  return res.json() as Promise<T>;
}

type GraphQLResponse<T> = { data?: T; errors?: { message: string }[] };

export async function graphql<T>(
  query: string,
  variables: Record<string, unknown>
): Promise<T> {
  const res = await fetch(GITHUB_GRAPHQL, {
    method: "POST",
    headers: { ...baseHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`GraphQL ${res.status}`);
  const json = (await res.json()) as GraphQLResponse<T>;
  if (json.errors?.length) throw new Error(`GraphQL: ${json.errors[0].message}`);
  return json.data as T;
}

/* ─────────────────────────────────────────────────────────────
 * Raw repository shape (normalized REST / GraphQL)
 * ───────────────────────────────────────────────────────────── */

export type RawRepo = {
  name: string;
  description: string | null;
  homepageUrl: string | null;
  url: string;
  isArchived: boolean;
  isFork: boolean;
  isPrivate: boolean;
  stars: number;
  forks: number;
  watchers: number;
  openIssues: number;
  pushedAt: string | null;
  createdAt: string;
  updatedAt: string;
  license: string | null;
  language: string | null;
  languageColor: string | null;
  topics: string[];
  commitCount: number;
  /**
   * Whether `commitCount` is real. Only the GraphQL query counts commits; the
   * REST fallback reports 0 for every repository, which must not be read as
   * "this repository is empty".
   */
  commitCountKnown?: boolean;
  hasReadme: boolean;
  releasesCount: number;
  size: number;
  defaultBranch: string;
};

const GITHUB_LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#3572A5",
  Go: "#00ADD8",
  Rust: "#dea584",
  C: "#555555",
  "C++": "#f34b7d",
  "C#": "#178600",
  Java: "#b07219",
  PHP: "#4F5D95",
  Ruby: "#701516",
  Swift: "#F05138",
  Kotlin: "#A97BFF",
  Dart: "#00B4AB",
  HTML: "#e34c26",
  CSS: "#563d7c",
  SCSS: "#c6538c",
  Shell: "#89e051",
  Dockerfile: "#384d54",
  SQL: "#e38c00",
  Vue: "#41b883",
  Svelte: "#ff3e00",
};

export function languageColor(name: string | null): string | null {
  if (!name) return null;
  if (GITHUB_LANGUAGE_COLORS[name]) return GITHUB_LANGUAGE_COLORS[name];
  // deterministic fallback color for unknown languages
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${hash}, 65%, 55%)`;
}

/* ─────────────────────────────────────────────────────────────
 * Repository list (GraphQL or REST)
 * ───────────────────────────────────────────────────────────── */

const REPOS_QUERY = `
query Repos($login: String!, $cursor: String) {
  user(login: $login) {
    repositories(
      first: 50
      after: $cursor
      ownerAffiliations: OWNER
      orderBy: { field: UPDATED_AT, direction: DESC }
    ) {
      pageInfo { hasNextPage endCursor }
      nodes {
        name description url homepageUrl isArchived isFork isPrivate
        stargazerCount forkCount watchers { totalCount }
        pushedAt createdAt updatedAt
        licenseInfo { spdxId }
        primaryLanguage { name color }
        repositoryTopics(first: 10) { nodes { topic { name } } }
        defaultBranchRef {
          name
          target { ... on Commit { history(first: 0) { totalCount } } }
        }
        releases { totalCount }
        object(expression: "HEAD") { ... on Tree { entries { name } } }
        diskUsage
        issues { totalCount }
      }
    }
  }
}`;

type RepoNode = {
  name: string;
  description: string | null;
  url: string;
  homepageUrl: string | null;
  isArchived: boolean;
  isFork: boolean;
  isPrivate: boolean;
  isDisabled: boolean;
  stargazerCount: number;
  forkCount: number;
  watchers: { totalCount: number };
  pushedAt: string | null;
  createdAt: string;
  updatedAt: string;
  licenseInfo: { spdxId: string } | null;
  primaryLanguage: { name: string; color: string } | null;
  repositoryTopics: { nodes: { topic: { name: string } }[] };
  defaultBranchRef: {
    name: string;
    target: { history: { totalCount: number } };
  } | null;
  releases: { totalCount: number };
  object: { entries: { name: string }[] } | null;
  diskUsage: number;
  issues: { totalCount: number };
};

function hasReadme(entries: { name: string }[] | undefined): boolean {
  if (!entries) return false;
  const names = entries.map((e) => e.name.toLowerCase());
  return names.some(
    (n) => n === "readme" || n.startsWith("readme.md") || n.startsWith("readme.")
  );
}

export async function fetchReposGraphQL(): Promise<RawRepo[]> {
  const repos: RawRepo[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 6; page++) {
    type ReposPage = {
      user: {
        repositories: {
          pageInfo: { hasNextPage: boolean; endCursor: string };
          nodes: RepoNode[];
        };
      };
    };
    const data: ReposPage = await graphql<ReposPage>(REPOS_QUERY, {
      login: githubUsername,
      cursor,
    });
    const { repositories } = data.user;
    for (const n of repositories.nodes) {
      if (n.isPrivate || n.isDisabled) continue;
      const topics = n.repositoryTopics.nodes.map((t) => t.topic.name);
      repos.push({
        name: n.name,
        description: n.description,
        homepageUrl: n.homepageUrl,
        url: n.url,
        isArchived: n.isArchived,
        isFork: n.isFork,
        isPrivate: false,
        stars: n.stargazerCount,
        forks: n.forkCount,
        watchers: n.watchers.totalCount,
        openIssues: n.issues.totalCount,
        pushedAt: n.pushedAt,
        createdAt: n.createdAt,
        updatedAt: n.updatedAt,
        license: n.licenseInfo?.spdxId ?? null,
        language: n.primaryLanguage?.name ?? null,
        languageColor: n.primaryLanguage?.color ?? null,
        topics,
        commitCount: n.defaultBranchRef?.target.history.totalCount ?? 0,
        commitCountKnown: true,
        hasReadme: hasReadme(n.object?.entries),
        releasesCount: n.releases.totalCount,
        size: n.diskUsage,
        defaultBranch: n.defaultBranchRef?.name ?? "main",
      });
    }
    if (!repositories.pageInfo.hasNextPage || !repositories.pageInfo.endCursor) break;
    cursor = repositories.pageInfo.endCursor;
  }
  return repos;
}

type RestRepo = {
  name: string;
  description: string | null;
  homepage: string | null;
  html_url: string;
  archived: boolean;
  fork: boolean;
  private: boolean;
  disabled: boolean;
  stargazers_count: number;
  forks_count: number;
  watchers_count: number;
  open_issues_count: number;
  pushed_at: string | null;
  created_at: string;
  updated_at: string;
  license: { spdx_id: string | null } | null;
  language: string | null;
  topics: string[];
  size: number;
  default_branch: string;
};

export async function fetchReposREST(
  etag?: string
): Promise<{ repos: RawRepo[]; etag: string | null; notModified: boolean }> {
  const repos: RawRepo[] = [];
  let newEtag: string | null = null;
  for (let page = 1; page <= 6; page++) {
    const headers: Record<string, string> = {};
    if (etag && page === 1) headers["If-None-Match"] = etag;
    const res = await githubFetchRaw(
      `/users/${githubUsername}/repos?affiliation=owner&sort=updated&per_page=100&page=${page}`,
      { headers }
    );
    if (page === 1 && res.status === 304) {
      return { repos: [], etag: etag ?? null, notModified: true };
    }
    if (page === 1) newEtag = res.headers.get("etag");
    const batch = (await res.json()) as RestRepo[];
    for (const r of batch) {
      if (r.private || r.disabled) continue;
      repos.push({
        name: r.name,
        description: r.description,
        homepageUrl: r.homepage,
        url: r.html_url,
        isArchived: r.archived,
        isFork: r.fork,
        isPrivate: r.private,
        stars: r.stargazers_count,
        forks: r.forks_count,
        watchers: r.watchers_count,
        openIssues: r.open_issues_count,
        pushedAt: r.pushed_at,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        license: r.license?.spdx_id ?? null,
        language: r.language,
        languageColor: languageColor(r.language),
        topics: r.topics ?? [],
        commitCount: 0,
        commitCountKnown: false,
        hasReadme: false,
        releasesCount: 0,
        size: r.size,
        defaultBranch: r.default_branch,
      });
    }
    if (batch.length < 100) break;
  }
  return { repos, etag: newEtag, notModified: false };
}

/* ─────────────────────────────────────────────────────────────
 * Per-repository detail fetchers (raw, uncached — the sync layer
 * in lib/sync.ts decides when to call these)
 * ───────────────────────────────────────────────────────────── */

export async function fetchReadme(repo: string): Promise<string | null> {
  const res = await fetch(`${API}/repos/${githubUsername}/${repo}/readme`, {
    headers: { ...baseHeaders(), Accept: "application/vnd.github.raw+json" },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const body = await res.text();
  // GitHub's Contents API normally returns the file object (raw JSON with a
  // base64 `content` field). Decode it — never pass API metadata downstream.
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    if (parsed && typeof parsed === "object") {
      if (typeof parsed.content === "string") {
        return Buffer.from(parsed.content, "base64").toString("utf-8");
      }
      if (typeof parsed.name === "string") return null; // metadata, no content
    }
  } catch {
    // not JSON — a plain Markdown body, pass through
  }
  return body;
}

export async function fetchContributors(repo: string): Promise<Contributor[]> {
  const list = await githubFetch<
    { login: string; avatar_url: string; contributions: number; html_url: string }[]
  >(`/repos/${githubUsername}/${repo}/contributors?per_page=10`);
  return list.map((c) => ({
    login: c.login,
    avatarUrl: c.avatar_url,
    contributions: c.contributions,
    url: c.html_url,
  }));
}

export async function fetchLatestRelease(repo: string): Promise<Release | null> {
  const r = await githubFetch<{
    name: string;
    tag_name: string;
    published_at: string;
    html_url: string;
    body: string | null;
  }>(`/repos/${githubUsername}/${repo}/releases/latest`);
  return {
    name: r.name || r.tag_name,
    tagName: r.tag_name,
    publishedAt: r.published_at,
    url: r.html_url,
    body: r.body,
  };
}

export async function fetchCommitActivity(repo: string): Promise<number[]> {
  const data = await githubFetch<{ total: number; week: number }[]>(
    `/repos/${githubUsername}/${repo}/stats/commit_activity`
  );
  return data.map((w) => w.total);
}

export async function fetchLanguages(repo: string): Promise<Record<string, number>> {
  return await githubFetch<Record<string, number>>(
    `/repos/${githubUsername}/${repo}/languages`
  );
}

/* ─────────────────────────────────────────────────────────────
 * OpenGraph image of a repository homepage (used as cover)
 * ───────────────────────────────────────────────────────────── */

const TAG = "github";

export const getOgImage = unstable_cache(
  async (homepage: string): Promise<string | null> => {
    const cacheKey = `og-${homepage.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80)}`;
    const cached = fileCacheGet<string>(cacheKey);
    if (cached) return cached;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(homepage, {
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; PortfolioBot)" },
        cache: "no-store",
        redirect: "follow",
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      const html = await res.text();
      const ogImage = extractOgImage(html);
      if (ogImage) fileCacheSet(cacheKey, ogImage, 7 * 24 * 3600 * 1000);
      return ogImage ?? null;
    } catch {
      return null;
    }
  },
  ["og-image"],
  { revalidate: 604800, tags: [TAG] }
);
