export type ScoreWeights = {
  readme: number;
  website: number;
  description: number;
  recentActivity: number;
  stars: number;
  starsBonus: number;
  topics: number;
  license: number;
  forks: number;
  commits: number;
  releases: number;
};

export const scoringConfig = {
  /** Master switch — set to false to display every non-hidden repository. */
  enabled: true,
  /** Minimum score a repository needs to appear automatically.
   *  0 = show everything not explicitly hidden (good default; the admin
   *  dashboard handles curation). Raise it to filter low-signal repos. */
  threshold: 0,
  /** Optional per-rule multipliers (0–1) for repositories matching a topic. */
  topicBoost: { "hacktoberfest": 0, "good-first-issue": 0 },
  /** Signal weights — tune these to change what "useful" means. */
  weights: {
    readme: 20, // Has a README
    website: 20, // Has a homepage / live URL
    description: 10, // Has a description
    recentActivity: 15, // Pushed within the last 90 days
    stars: 10, // Has at least one star
    starsBonus: 0.4, // +0.4 per star (capped by the engine at 10 extra)
    topics: 5, // Has topics
    license: 5, // Has a license
    forks: 3, // Has forks
    commits: 5, // More than 30 commits on default branch
    releases: 3, // Has at least one release
  } satisfies ScoreWeights,
  /** Repositories whose name matches these patterns are hidden automatically. */
  ignoreNamePatterns: [
    /^test/i,
    /^demo/i,
    /practice/i,
    /sandbox/i,
    /learning/i,
    /^\blearn\b/i,
    /temp/i,
    /^old/i,
    /backup/i,
    /playground/i,
    /scratch/i,
    /^dotfiles/i,
    /^notes/i,
    /^todo/i,
    /^untitled/i,
  ],
  /** Repositories with zero commits are never shown automatically. */
  hideEmptyRepos: true,
  includeForks: false,
  includeArchived: false,
} as const;
