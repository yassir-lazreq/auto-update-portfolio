import type { OverridesConfig } from "@/lib/config/schemas";
import type { ProjectShowcase } from "@/lib/showcase";

export type ScoreBreakdown = Record<string, number>;

export type Project = {
  /** GitHub repository name */
  name: string;
  /** URL-safe slug */
  slug: string;
  description: string | null;
  homepage: string | null;
  url: string;
  stars: number;
  forks: number;
  watchers: number;
  openIssues: number;
  language: string | null;
  languageColor: string | null;
  topics: string[];
  license: string | null;
  createdAt: string;
  updatedAt: string;
  pushedAt: string | null;
  isArchived: boolean;
  isFork: boolean;
  /** Presence of a README (fetched for detail page) */
  hasReadme: boolean;
  commitCount: number;
  hasReleases: boolean;
  releasesCount: number;
  size: number;
  defaultBranch: string;
  /** Automatic usefulness score (0–100) */
  score: number;
  breakdown: ScoreBreakdown;
  /** Whether the scoring engine considered it worth showing */
  autoVisible: boolean;
  /** Reason why it is/isn't visible */
  visibility: string[];
  /** Manual overrides applied from data/overrides.json */
  override: {
    featured: boolean;
    pinned: boolean;
    hidden: boolean;
    forceVisible: boolean;
    cover: string | null;
    customDescription: string | null;
    demo: string | null;
    order: number;
  };
  /** Final resolution for rendering */
  isFeatured: boolean;
  isVisible: boolean;
  cover: string | null;
  /** Automatic visual + provenance produced by the showcase pipeline */
  showcase: ProjectShowcase | null;
};

export type GitHubUser = {
  login: string;
  name: string | null;
  avatarUrl: string;
  bio: string | null;
  location: string | null;
  company: string | null;
  blog: string | null;
  email: string | null;
  publicRepos: number;
  followers: number;
  following: number;
  totalStars: number;
  totalForks: number;
  totalCommits: number;
  createdAt: string;
  url: string;
};

export type Contributor = {
  login: string;
  avatarUrl: string;
  contributions: number;
  url: string;
};

export type Release = {
  name: string;
  tagName: string;
  publishedAt: string | null;
  url: string;
  body: string | null;
};

export type ContributionDay = {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
};

export type ContributionWeek = ContributionDay[];

export type LanguageShare = {
  name: string;
  bytes: number;
  color: string | null;
  percent: number;
};

export type ActivityEvent = {
  id: string;
  type: string;
  repo: string;
  repoUrl: string;
  createdAt: string;
  description: string;
};

/** Manual overrides applied from data/overrides.json (inferred from Zod schema). */
export type Overrides = OverridesConfig;
