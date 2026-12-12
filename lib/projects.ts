import { unstable_cache } from "next/cache";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { scoringConfig } from "@/config/scoring";
import { getProjectOverrides, revalidateSeconds } from "@/lib/config";
import { getOgImage, type RawRepo } from "@/lib/github";
import { getRawRepos } from "@/lib/sync";
import { matchesIgnorePattern, scoreRepository } from "@/lib/scoring";
import { getShowcaseEntry, getShowcaseManifest, toProjectShowcase } from "@/lib/showcase";
import type { Overrides, Project } from "@/lib/types";
import { slugify } from "@/lib/utils";

export const OVERRIDES_PATH = path.join(process.cwd(), "data", "overrides.json");

/** Manual curation from `private/projects.json`, merged UNDER the admin overrides. */
export function getMergedOverrides(): Overrides {
  const admin = readOverrides();
  const manual = getProjectOverrides();
  return {
    featured: [...manual.featured, ...admin.featured],
    hidden: [...manual.hidden, ...admin.hidden],
    pinned: [...manual.pinned, ...admin.pinned],
    visible: [...manual.visible, ...admin.visible],
    order: [...manual.order, ...admin.order],
    covers: { ...manual.covers, ...admin.covers },
    descriptions: { ...manual.descriptions, ...admin.descriptions },
    demos: { ...manual.demos, ...admin.demos },
    showForks: admin.showForks ?? manual.showForks,
    threshold: admin.threshold ?? manual.threshold,
  };
}

export function readOverrides(): Overrides {
  const fallback: Overrides = {
    featured: [],
    hidden: [],
    pinned: [],
    visible: [],
    order: [],
    covers: {},
    descriptions: {},
    demos: {},
    showForks: null,
    threshold: null,
  };
  try {
    if (!existsSync(OVERRIDES_PATH)) return fallback;
    const parsed = JSON.parse(readFileSync(OVERRIDES_PATH, "utf-8"));
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

export function writeOverrides(overrides: Overrides): { ok: boolean; error?: string } {
  try {
    writeFileSync(OVERRIDES_PATH, JSON.stringify(overrides, null, 2) + "\n", "utf-8");
    return { ok: true };
  } catch (error) {
    // e.g. read-only filesystem on serverless deployments
    return { ok: false, error: error instanceof Error ? error.message : "write failed" };
  }
}

export function toProject(repo: RawRepo, overrides: Overrides): Project {
  const name = repo.name;
  const { score, breakdown } = scoreRepository(repo);
  const showcase = toProjectShowcase(getShowcaseEntry(name));

  const threshold = overrides.threshold ?? scoringConfig.threshold;
  const orderIndex = overrides.order.indexOf(name);

  const ignorePattern = matchesIgnorePattern(name);
  // commitCount is only trustworthy when GraphQL provided it: the REST
  // fallback reports 0 for every repository, so treating that as "empty" hid
  // every project whenever GraphQL was unavailable.
  const commitCountKnown = repo.commitCountKnown ?? repo.commitCount > 0;
  const tooEmpty = scoringConfig.hideEmptyRepos && commitCountKnown && repo.commitCount === 0;

  let autoVisible = true;
  const visibility: string[] = [];

  if (scoringConfig.enabled) {
    if (ignorePattern) {
      autoVisible = false;
      visibility.push("name matches an ignored pattern");
    }
    if (tooEmpty) {
      autoVisible = false;
      visibility.push("no commits");
    }
    if (score < threshold) {
      autoVisible = false;
      visibility.push(`score ${score} below threshold ${threshold}`);
    }
  }
  if (autoVisible) {
    visibility.push(`score ${score} ≥ threshold ${threshold}`);
  }

  const override = {
    featured: overrides.featured.includes(name),
    pinned: overrides.pinned.includes(name),
    hidden: overrides.hidden.includes(name),
    forceVisible: overrides.visible.includes(name),
    cover: overrides.covers[name] ?? null,
    customDescription: overrides.descriptions[name] ?? null,
    demo: overrides.demos[name] ?? null,
    order: orderIndex,
  };

  const showForks = overrides.showForks ?? scoringConfig.includeForks;

  let isVisible = autoVisible || override.forceVisible || override.featured;
  if (override.hidden) isVisible = false;
  if (repo.isArchived && scoringConfig.includeArchived === false && !override.featured)
    isVisible = false;
  if (repo.isFork && !showForks && !override.featured) isVisible = false;

  return {
    name,
    slug: slugify(name),
    description: override.customDescription ?? repo.description,
    homepage: repo.homepageUrl,
    url: repo.url,
    stars: repo.stars,
    forks: repo.forks,
    watchers: repo.watchers,
    openIssues: repo.openIssues,
    language: repo.language,
    languageColor: repo.languageColor,
    topics: repo.topics,
    license: repo.license,
    createdAt: repo.createdAt,
    updatedAt: repo.updatedAt,
    pushedAt: repo.pushedAt,
    isArchived: repo.isArchived,
    isFork: repo.isFork,
    hasReadme: repo.hasReadme,
    commitCount: repo.commitCount,
    hasReleases: repo.releasesCount > 0,
    releasesCount: repo.releasesCount,
    size: repo.size,
    defaultBranch: repo.defaultBranch,
    score,
    breakdown,
    autoVisible,
    visibility,
    override,
    isFeatured: override.featured || override.pinned,
    isVisible,
    cover: override.cover ?? showcase?.imageUrl ?? null,
    showcase,
  };
}

export async function getProjects(): Promise<Project[]> {
  const [repos, overrides] = await Promise.all([getRawRepos(), Promise.resolve(getMergedOverrides())]);
  return repos.map((repo) => toProject(repo, overrides));
}

/** Projects that deserve to be shown on the portfolio. */
export async function getVisibleProjects(): Promise<Project[]> {
  const projects = await getProjects();
  return projects.filter((p) => p.isVisible);
}

/** The projects displayed in the "Featured" section. */
export async function getFeaturedProjects(): Promise<Project[]> {
  const overrides = getMergedOverrides();
  const visible = await getVisibleProjects();
  const byName = new Map(visible.map((p) => [p.name, p]));

  const ordered: Project[] = [];
  for (const name of overrides.featured) {
    const p = byName.get(name);
    if (p && !ordered.includes(p)) ordered.push(p);
  }
  for (const name of overrides.pinned) {
    const p = byName.get(name);
    if (p && !ordered.includes(p)) ordered.push(p);
  }
  const rest = visible
    .filter((p) => !ordered.includes(p))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const featured = [...ordered, ...rest];

  const manual = ordered;
  const automatic = featured.filter((p) => !manual.includes(p));

  if (manual.length >= 6) return manual;
  return [...manual, ...automatic].slice(0, 6);
}

export async function getProjectBySlug(slug: string): Promise<Project | undefined> {
  const projects = await getProjects();
  return projects.find((p) => p.slug === slug);
}

/** Resolve a cover image: override → showcase asset → homepage og:image → null (UI falls back to a generated gradient). */
export async function resolveCover(project: Project): Promise<string | null> {
  if (project.override.cover) return project.override.cover;
  if (project.showcase?.imageUrl) return project.showcase.imageUrl;
  if (project.homepage) {
    try {
      return await getOgImage(project.homepage);
    } catch {
      return null;
    }
  }
  return null;
}

export const getCachedVisibleProjects = unstable_cache(
  async () => getVisibleProjects(),
  // The manifest version is part of the cache key: a refreshed showcase must
  // never be hidden behind a cached project list with stale cover URLs.
  ["visible-projects", getShowcaseManifest()?.generated_at ?? "no-showcase"],
  { revalidate: revalidateSeconds, tags: ["github", "showcase"] }
);
