import { unstable_cache } from "next/cache";
import { getProfile, revalidateSeconds } from "@/lib/config";
import "@/lib/env";
import { fileCacheDelete, fileCacheGet, fileCacheGetStale, fileCacheSet } from "@/lib/file-cache";
import {
  fetchCommitActivity,
  fetchContributors,
  fetchLanguages,
  fetchLatestRelease,
  fetchReadme,
  fetchReposGraphQL,
  fetchReposREST,
  githubFetch,
  graphql,
  hasToken,
  languageColor,
  type RawRepo,
} from "@/lib/github";
import type {
  ActivityEvent,
  ContributionWeek,
  Contributor,
  GitHubUser,
  LanguageShare,
  Release,
} from "@/lib/types";

const REVALIDATE = revalidateSeconds;
const { githubUsername, name } = getProfile();
const TAG = "github";

const LIST_TTL_MS = 60 * 60 * 1000; // repo list: 1h
const DETAIL_MAX_AGE_MS = 24 * 60 * 60 * 1000; // unchanged repo details: up to 24h

/**
 * A per-repository snapshot of everything the portfolio renders for a repo.
 * Snapshots are persisted in the file cache and refreshed only when the repo
 * actually changed (`pushedAt`/`updatedAt` delta from the list) or once every
 * 24h — a full build therefore costs ~0 GitHub API calls between pushes.
 */
export type RepoSnapshot = {
  repo: RawRepo;
  readme: string | null;
  languages: Record<string, number> | null;
  release: Release | null;
  contributors: Contributor[] | null;
  commitActivity: number[] | null;
  fetchedAt: number;
};

function listKey() {
  return `repos-${githubUsername}`;
}

function listMetaKey() {
  return `repos-meta-${githubUsername}`;
}

function snapshotKey(repo: string) {
  return `snapshot-${repo.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}

/**
 * REST mode cannot cheaply know commit counts / README presence / releases.
 * When a stale GraphQL list exists, carry those fields over by repository name
 * so a token failure or GraphQL outage doesn't zero the profile aggregates.
 */
function mergeRepoMetadata(fresh: RawRepo[], stale: RawRepo[] | null): RawRepo[] {
  if (!stale?.length) return fresh;
  const byName = new Map(stale.map((repo) => [repo.name, repo]));
  return fresh.map((repo) => {
    const old = byName.get(repo.name);
    if (!old) return repo;
    return {
      ...repo,
      commitCount: repo.commitCount || old.commitCount,
      commitCountKnown: repo.commitCountKnown || old.commitCountKnown,
      hasReadme: repo.hasReadme || old.hasReadme,
      releasesCount: repo.releasesCount || old.releasesCount,
      watchers: repo.watchers || old.watchers,
      openIssues: repo.openIssues || old.openIssues,
    };
  });
}

/* ─────────────────────────────────────────────────────────────
 * Repository list — file-cached, ETag-validated in REST mode
 * ───────────────────────────────────────────────────────────── */

export async function getRepoList(): Promise<{ repos: RawRepo[]; cached: boolean }> {
  const key = listKey();
  const metaKey = listMetaKey();
  const cached = fileCacheGet<RawRepo[]>(key);
  // Stale copy (ignores TTL): served when a refresh fails so a transient
  // GitHub outage never blanks the site.
  const stale = cached ?? fileCacheGetStale<RawRepo[]>(key);
  const meta = fileCacheGet<{ etag: string | null }>(metaKey);

  // Fresh cache hit without a stored etag (legacy entry) — trust the TTL.
  if (cached && !meta) return { repos: cached, cached: true };

  if (hasToken()) {
    // GraphQL has no conditional requests — the 1h file TTL is the guard.
    if (cached) return { repos: cached, cached: true };
    try {
      const repos = await fetchReposGraphQL();
      if (repos.length > 0) fileCacheSet(key, repos, LIST_TTL_MS);
      return { repos, cached: false };
    } catch (error) {
      if (stale) return { repos: stale, cached: true };
      // The token may be expired/revoked or GraphQL unavailable. Public REST
      // still yields stars, forks and repo metadata — better than empty stats.
      try {
        const { repos, etag } = await fetchReposREST();
        const merged = mergeRepoMetadata(repos, stale);
        if (merged.length > 0) {
          fileCacheSet(key, merged, LIST_TTL_MS);
          if (etag) fileCacheSet(metaKey, { etag }, LIST_TTL_MS);
        }
        return { repos: merged, cached: false };
      } catch {
        throw error;
      }
    }
  }

  try {
    const { repos, etag, notModified } = await fetchReposREST(meta?.etag ?? undefined);
    if (notModified && cached) {
      // 304 — nothing changed; extend the cache so we keep serving without calls.
      fileCacheSet(key, cached, LIST_TTL_MS);
      return { repos: cached, cached: true };
    }
    if (repos.length > 0) {
      const merged = mergeRepoMetadata(repos, stale);
      fileCacheSet(key, merged, LIST_TTL_MS);
      if (etag) fileCacheSet(metaKey, { etag }, LIST_TTL_MS);
      return { repos: merged, cached: false };
    }
    return stale ? { repos: stale, cached: true } : { repos: [], cached: false };
  } catch {
    // API unreachable / rate limited — fall back to whatever we have.
    return stale ? { repos: stale, cached: true } : { repos: [], cached: false };
  }
}

/* ─────────────────────────────────────────────────────────────
 * Per-repository snapshots — refetch only when changed
 * ───────────────────────────────────────────────────────────── */

export async function loadSnapshot(name: string): Promise<RepoSnapshot | null> {
  const cached = fileCacheGet<RepoSnapshot>(snapshotKey(name));
  const { repos } = await getRepoList();
  const listRepo = repos.find((r) => r.name === name);

  if (!listRepo) return cached; // deleted upstream — serve last known data or null

  if (cached) {
    const pushedChanged =
      cached.repo.pushedAt !== listRepo.pushedAt ||
      cached.repo.updatedAt !== listRepo.updatedAt;
    const pastMaxAge = Date.now() - cached.fetchedAt > DETAIL_MAX_AGE_MS;
    if (!pushedChanged && !pastMaxAge) return cached;
  }

  return refreshSnapshot(name, listRepo);
}

export async function refreshSnapshot(
  name: string,
  repo: RawRepo
): Promise<RepoSnapshot | null> {
  const results = await Promise.allSettled([
    fetchReadme(name),
    fetchLanguages(name),
    fetchLatestRelease(name),
    fetchContributors(name),
    fetchCommitActivity(name),
  ]);
  const values = results.map((r) => (r.status === "fulfilled" ? r.value : null));
  // Only persist when at least one detail came through — caching an all-null
  // snapshot would poison the repo for 24h during a rate-limit window.
  if (values.every((v) => v === null)) return null;

  const [readme, languages, release, contributors, commitActivity] = values as [
    string | null,
    Record<string, number> | null,
    Release | null,
    Contributor[] | null,
    number[] | null,
  ];
  const snapshot: RepoSnapshot = {
    repo,
    readme,
    languages,
    release,
    contributors,
    commitActivity,
    fetchedAt: Date.now(),
  };
  fileCacheSet(snapshotKey(name), snapshot, DETAIL_MAX_AGE_MS);
  return snapshot;
}

/* ─────────────────────────────────────────────────────────────
 * Targeted invalidation (used by the GitHub webhook)
 * ───────────────────────────────────────────────────────────── */

/** Drop everything cached for one repository — next request refetches it. */
export function invalidateRepo(name: string) {
  fileCacheDelete(snapshotKey(name));
}

/** Drop the repo list + derived profile aggregates — next request refetches them. */
export function invalidateRepoList() {
  fileCacheDelete(listKey());
  fileCacheDelete(listMetaKey());
  fileCacheDelete(`user-${githubUsername}`);
}

/* ─────────────────────────────────────────────────────────────
 * Public getters (unstable_cache for runtime dedupe + revalidation)
 * ───────────────────────────────────────────────────────────── */

export const getRawRepos = unstable_cache(
  async (): Promise<RawRepo[]> => {
    try {
      const { repos } = await getRepoList();
      return repos;
    } catch (error) {
      console.warn(
        `[github] failed to fetch repositories for ${githubUsername}:`,
        error instanceof Error ? error.message : error
      );
      return [];
    }
  },
  ["repos", githubUsername],
  { revalidate: REVALIDATE, tags: [TAG] }
);

export const getUser = unstable_cache(
  async (): Promise<GitHubUser> => {
    const fallback: GitHubUser = {
      login: githubUsername,
      name: name,
      avatarUrl: `https://github.com/${githubUsername}.png`,
      bio: null,
      location: null,
      company: null,
      blog: null,
      email: null,
      publicRepos: 0,
      followers: 0,
      following: 0,
      totalStars: 0,
      totalForks: 0,
      totalCommits: 0,
      createdAt: new Date().toISOString(),
      url: `https://github.com/${githubUsername}`,
    };
    try {
      const key = `user-${githubUsername}`;
      const cached = fileCacheGet<GitHubUser>(key);
      if (cached) return cached;
      const [profile, repos] = await Promise.all([
        githubFetch<{
          login: string;
          name: string | null;
          avatar_url: string;
          bio: string | null;
          location: string | null;
          company: string | null;
          blog: string | null;
          email: string | null;
          public_repos: number;
          followers: number;
          following: number;
          created_at: string;
          html_url: string;
        }>(`/users/${githubUsername}`),
        getRawRepos(),
      ]);

      const owned = repos.filter((r) => !r.isFork);
      // GitHub can expose the profile while the repository list fails (bad
      // token, rate limit). Never replace known aggregates with zeros — keep
      // the last stale values instead so ISR revalidation can't blank the UI.
      const staleUser = fileCacheGetStale<GitHubUser>(key);
      const totals =
        repos.length > 0
          ? {
              totalStars: owned.reduce((sum, r) => sum + r.stars, 0),
              totalForks: owned.reduce((sum, r) => sum + r.forks, 0),
              totalCommits: owned.reduce((sum, r) => sum + r.commitCount, 0),
            }
          : staleUser
            ? {
                totalStars: staleUser.totalStars,
                totalForks: staleUser.totalForks,
                totalCommits: staleUser.totalCommits,
              }
            : { totalStars: 0, totalForks: 0, totalCommits: 0 };
      const totalCommits =
        totals.totalCommits > 0 ? totals.totalCommits : (staleUser?.totalCommits ?? 0);
      const user: GitHubUser = {
        login: profile.login,
        name: profile.name ?? profile.login,
        avatarUrl: profile.avatar_url,
        bio: profile.bio,
        location: profile.location,
        company: profile.company,
        blog: profile.blog,
        email: profile.email,
        publicRepos: profile.public_repos,
        followers: profile.followers,
        following: profile.following,
        totalStars: totals.totalStars,
        totalForks: totals.totalForks,
        totalCommits,
        createdAt: profile.created_at,
        url: profile.html_url,
      };
      if (repos.length > 0 || staleUser) fileCacheSet(key, user);
      return user;
    } catch (error) {
      console.warn(
        `[github] failed to fetch user profile for ${githubUsername}:`,
        error instanceof Error ? error.message : error
      );
      return fallback;
    }
  },
  ["user", githubUsername],
  { revalidate: REVALIDATE, tags: [TAG] }
);

/* Contribution calendar (GraphQL only) */

const CONTRIBUTIONS_QUERY = `
query Contributions($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar {
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
  }
}`;

const LEVELS: Record<string, 0 | 1 | 2 | 3 | 4> = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

export const getContributions = unstable_cache(
  async (): Promise<ContributionWeek[]> => {
    if (!hasToken()) return [];
    try {
      const to = new Date();
      const from = new Date();
      from.setFullYear(from.getFullYear() - 1);
      const data = await graphql<{
        user: {
          contributionsCollection: {
            contributionCalendar: {
              weeks: {
                contributionDays: {
                  date: string;
                  contributionCount: number;
                  contributionLevel: string;
                }[];
              }[];
            };
          };
        };
      }>(CONTRIBUTIONS_QUERY, {
        login: githubUsername,
        from: from.toISOString(),
        to: to.toISOString(),
      });
      return data.user.contributionsCollection.contributionCalendar.weeks.map((w) =>
        w.contributionDays.map((d) => ({
          date: d.date,
          count: d.contributionCount,
          level: LEVELS[d.contributionLevel] ?? 0,
        }))
      );
    } catch (error) {
      console.warn(
        `[github] failed to fetch contributions for ${githubUsername}:`,
        error instanceof Error ? error.message : error
      );
      return [];
    }
  },
  ["contributions", githubUsername],
  { revalidate: 86400, tags: [TAG] }
);

/* Recent public activity */

export const getRecentActivity = unstable_cache(
  async (): Promise<ActivityEvent[]> => {
    try {
      const events = await githubFetch<
        {
          id: string;
          type: string;
          created_at: string;
          repo: { name: string; url: string };
          payload: { ref_type?: string; action?: string; ref?: string; size?: number };
        }[]
      >(`/users/${githubUsername}/events/public?per_page=40`);
      const meaningful = events.filter((e) =>
        [
          "PushEvent",
          "CreateEvent",
          "ReleaseEvent",
          "IssuesEvent",
          "PullRequestEvent",
          "ForkEvent",
          "WatchEvent",
          "PublicEvent",
          "GollumEvent",
        ].includes(e.type)
      );
      return meaningful.slice(0, 12).map((e) => ({
        id: e.id,
        type: e.type,
        repo: e.repo.name.split("/").pop() ?? e.repo.name,
        repoUrl: e.repo.url,
        createdAt: e.created_at,
        description: describeEvent(e.type, e.payload),
      }));
    } catch {
      return [];
    }
  },
  ["activity", githubUsername],
  { revalidate: REVALIDATE, tags: [TAG] }
);

function describeEvent(
  type: string,
  payload: { ref_type?: string; action?: string; ref?: string; size?: number }
): string {
  switch (type) {
    case "PushEvent":
      return "Pushed commits";
    case "CreateEvent":
      return payload.ref_type === "tag"
        ? `Tagged ${payload.ref ?? ""}`
        : `Created ${payload.ref_type ?? "repository"}${payload.ref ? ` ${payload.ref}` : ""}`;
    case "ReleaseEvent":
      return "Published a release";
    case "IssuesEvent":
      return `Opened / updated an issue`;
    case "PullRequestEvent":
      return `Opened a pull request`;
    case "ForkEvent":
      return "Forked a repository";
    case "WatchEvent":
      return "Starred a repository";
    case "PublicEvent":
      return "Made a repository public";
    case "GollumEvent":
      return "Updated wiki pages";
    default:
      return "Activity";
  }
}

/* ─────────────────────────────────────────────────────────────
 * Per-repository details — backed by snapshots
 * ───────────────────────────────────────────────────────────── */

export const getReadme = unstable_cache(
  async (repo: string): Promise<string | null> => {
    try {
      return (await loadSnapshot(repo))?.readme ?? null;
    } catch {
      return null;
    }
  },
  ["readme"],
  { revalidate: 86400, tags: [TAG] }
);

export const getContributors = unstable_cache(
  async (repo: string): Promise<Contributor[]> => {
    try {
      return (await loadSnapshot(repo))?.contributors ?? [];
    } catch {
      return [];
    }
  },
  ["contributors"],
  { revalidate: 86400, tags: [TAG] }
);

export const getLatestRelease = unstable_cache(
  async (repo: string): Promise<Release | null> => {
    try {
      return (await loadSnapshot(repo))?.release ?? null;
    } catch {
      return null;
    }
  },
  ["release"],
  { revalidate: 86400, tags: [TAG] }
);

export const getCommitActivity = unstable_cache(
  async (repo: string): Promise<number[]> => {
    try {
      return (await loadSnapshot(repo))?.commitActivity ?? [];
    } catch {
      return [];
    }
  },
  ["commit-activity"],
  { revalidate: 86400, tags: [TAG] }
);

export const getLanguages = unstable_cache(
  async (repo: string): Promise<Record<string, number>> => {
    try {
      return (await loadSnapshot(repo))?.languages ?? {};
    } catch {
      return {};
    }
  },
  ["languages"],
  { revalidate: 86400, tags: [TAG] }
);

/* Language distribution across visible projects */

export async function getLanguageShares(repos: string[]): Promise<LanguageShare[]> {
  const perRepo = await Promise.all(
    repos.map(async (name) => ({ name, languages: await getLanguages(name) }))
  );
  const totals = new Map<string, number>();
  for (const { languages } of perRepo) {
    for (const [lang, bytes] of Object.entries(languages)) {
      totals.set(lang, (totals.get(lang) ?? 0) + bytes);
    }
  }
  const total = [...totals.values()].reduce((a, b) => a + b, 0);
  if (total === 0) return [];
  return [...totals.entries()]
    .map(([name, bytes]) => ({
      name,
      bytes,
      color: languageColor(name),
      percent: Math.round((bytes / total) * 1000) / 10,
    }))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 12);
}
