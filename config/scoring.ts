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
  /** Repositories whose name matches these patterns are hidden automatically.
   *
   *  The bar is "would a recruiter learn something from this repo?" — course
   *  exercises, warm-ups, answer keys and duplicate portfolio versions fail it.
   *  Add a keyword here rather than hiding one repo at a time: it keeps working
   *  for the next repository with the same name.
   */
  ignoreNamePatterns: [
    // Practice, scratch and throwaway names.
    /^test/i,
    /^demo/i,
    /practice/i,
    /sandbox/i,
    /^learning/i,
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

    // Course work: exercises, warm-ups, tutorials and answer keys.
    /warm[-_]?up/i, // warm_up1, warm-up-exercise
    /exercice|exercise/i, // exercice-en-c, warm_up_exercise
    /^tp[-_]?\d/i, // tp1, tp-02
    /^mini[-_]?projet/i, // mini-projet-1 … mini-projet-4
    /debrief/i, // debriefing-php-
    /correction/i, // yassir-sas-2025_correction
    /hackathon/i, // wolf_day_hackathon
    /live[-_]?coding/i, // live_coding_transfer_learning
    /^gestion[-_]/i, // gestion-airoport, gestion-contact: console CRUD drills
    /tutorial|^tuto\b/i,
    /^atelier|workshop/i,
    /^cours\b|^course\b|^formation\b/i,

    // Superseded portfolio versions — the live one is auto-update-portfolio.
    /^portfolio\d/i, // Portfolio1
    /^portfolio[-_]/i, // Portfolio-yassir
  ],
  /** Repositories with zero commits are never shown automatically. */
  hideEmptyRepos: true,
  includeForks: false,
  includeArchived: false,
} as const;
