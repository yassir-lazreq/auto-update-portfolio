import { scoringConfig } from "@/config/scoring";
import type { RawRepo } from "@/lib/github";
import type { ScoreBreakdown } from "@/lib/types";

export type ScoreResult = {
  score: number;
  breakdown: ScoreBreakdown;
};

export type QualityFactor = {
  key: string;
  label: string;
  points: number;
  max: number;
  description: string;
};

export type QualityGrade = "A" | "B" | "C" | "D" | "F";

/** Readme-derived signals (only available on pages that fetched the content). */
export type ReadmeSignals = {
  length: number;
  hasBadges: boolean;
  hasSections: boolean;
  mentionsCi: boolean;
  mentionsTests: boolean;
};

export type QualityReport = {
  grade: QualityGrade;
  percent: number;
  factors: QualityFactor[];
  readmeSignals: ReadmeSignals | null;
};

const DAY = 86_400_000;

const MAX_SCORE = 106; // sum of all factor maxima — used for the grade scale

function gradeFor(percent: number): QualityGrade {
  if (percent >= 80) return "A";
  if (percent >= 60) return "B";
  if (percent >= 40) return "C";
  if (percent >= 20) return "D";
  return "F";
}

function analyzeReadme(readme: string): ReadmeSignals {
  return {
    length: readme.length,
    hasBadges: /!\[[^\]]*\]\(https?:\/\/img\.shields\.io/i.test(readme) || /badge/i.test(readme.slice(0, 500)),
    hasSections: /^##{1,3}\s/m.test(readme),
    mentionsCi: /\b(CI|GitHub Actions|Travis|CircleCI)\b/i.test(readme),
    mentionsTests: /\b(test(ing|s)?|coverage|jest|vitest|pytest)\b/i.test(readme),
  };
}

/**
 * Modular quality analysis of a repository.
 *
 * Every factor maps to a configurable weight in config/scoring.ts. The
 * numeric score is the sum of awarded factor points and is guaranteed to be
 * identical to the legacy `scoreRepository` output — this is an analysis
 * layer, not a behavior change.
 *
 * `readme` (the rendered content, when available) enriches the report with
 * documentation signals; it never changes the score, so the admin dashboard
 * and the project page always agree.
 */
export function analyzeRepository(
  repo: RawRepo,
  readme: string | null = null,
  now = Date.now()
): QualityReport {
  const { weights } = scoringConfig;
  const factors: QualityFactor[] = [];

  const readmeFactor: QualityFactor = {
    key: "readme",
    label: "Documentation",
    points: repo.hasReadme ? weights.readme : 0,
    max: weights.readme,
    description: repo.hasReadme
      ? "Repository has a README."
      : "No README detected — a readme makes a project instantly more useful.",
  };
  factors.push(readmeFactor);

  const websiteFactor: QualityFactor = {
    key: "website",
    label: "Live website",
    points: repo.homepageUrl ? weights.website : 0,
    max: weights.website,
    description: repo.homepageUrl
      ? "Has a homepage / live URL."
      : "No homepage — add one via the repository settings to earn this factor.",
  };
  factors.push(websiteFactor);

  const descriptionFactor: QualityFactor = {
    key: "description",
    label: "Description",
    points: repo.description?.trim() ? weights.description : 0,
    max: weights.description,
    description: repo.description?.trim()
      ? "Repository has a description."
      : "No description set on GitHub.",
  };
  factors.push(descriptionFactor);

  const pushed = repo.pushedAt ? new Date(repo.pushedAt).getTime() : 0;
  const active = Boolean(pushed && now - pushed < 90 * DAY);
  factors.push({
    key: "recentActivity",
    label: "Recent activity",
    points: active ? weights.recentActivity : 0,
    max: weights.recentActivity,
    description: active
      ? "Pushed to within the last 90 days."
      : "No commits in the last 90 days.",
  });

  factors.push({
    key: "stars",
    label: "Stars",
    points: repo.stars > 0 ? weights.stars + Math.min(repo.stars * weights.starsBonus, 10) : 0,
    max: weights.stars + 10,
    description: repo.stars > 0
      ? `${repo.stars} star${repo.stars === 1 ? "" : "s"}.`
      : "No stars yet.",
  });

  factors.push({
    key: "topics",
    label: "Topics",
    points: repo.topics.length > 0 ? weights.topics : 0,
    max: weights.topics,
    description: repo.topics.length > 0
      ? `${repo.topics.length} topic${repo.topics.length === 1 ? "" : "s"}.`
      : "No topics — add some for discoverability.",
  });

  factors.push({
    key: "license",
    label: "License",
    points: repo.license ? weights.license : 0,
    max: weights.license,
    description: repo.license ? `Licensed under ${repo.license}.` : "No license detected.",
  });

  factors.push({
    key: "forks",
    label: "Forks",
    points: repo.forks > 0 ? weights.forks : 0,
    max: weights.forks,
    description: repo.forks > 0 ? `${repo.forks} fork${repo.forks === 1 ? "" : "s"}.` : "No forks.",
  });

  factors.push({
    key: "commits",
    label: "Commit history",
    points: repo.commitCount > 30 ? weights.commits : 0,
    max: weights.commits,
    description: repo.commitCount > 30
      ? `${repo.commitCount} commits on the default branch.`
      : "Fewer than 30 commits on the default branch.",
  });

  factors.push({
    key: "releases",
    label: "Releases",
    points: repo.releasesCount > 0 ? weights.releases : 0,
    max: weights.releases,
    description: repo.releasesCount > 0
      ? `${repo.releasesCount} release${repo.releasesCount === 1 ? "" : "s"}.`
      : "No releases published.",
  });

  const score = factors.reduce((sum, f) => sum + f.points, 0);
  const percent = Math.round((score / MAX_SCORE) * 100);

  return {
    grade: gradeFor(percent),
    percent,
    factors,
    readmeSignals: readme ? analyzeReadme(readme) : null,
  };
}

/**
 * Score a repository based on quality signals.
 * Every signal is configurable in config/scoring.ts.
 */
export function scoreRepository(repo: RawRepo, now = Date.now()): ScoreResult {
  const report = analyzeRepository(repo, null, now);
  const breakdown: ScoreBreakdown = {};
  for (const factor of report.factors) {
    if (factor.points > 0) breakdown[factor.key] = factor.points;
  }
  return { score: report.factors.reduce((sum, f) => sum + f.points, 0), breakdown };
}

/** Repositories whose name looks like a playground are hidden automatically. */
export function matchesIgnorePattern(name: string): boolean {
  return scoringConfig.ignoreNamePatterns.some((pattern) => pattern.test(name));
}
