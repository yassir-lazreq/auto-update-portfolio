import { describe, expect, it } from "vitest";
import {
  analyzeRepository,
  matchesIgnorePattern,
  scoreRepository,
  type QualityGrade,
} from "@/lib/scoring";
import type { RawRepo } from "@/lib/github";

function makeRepo(overrides: Partial<RawRepo> = {}): RawRepo {
  return {
    name: "repo",
    description: "A useful repository",
    homepageUrl: "https://example.com",
    url: "https://github.com/user/repo",
    isArchived: false,
    isFork: false,
    isPrivate: false,
    stars: 25, // 10 base + capped 10 bonus = full stars factor
    forks: 2,
    watchers: 1,
    openIssues: 0,
    pushedAt: new Date().toISOString(),
    createdAt: "2023-01-01T00:00:00Z",
    updatedAt: new Date().toISOString(),
    license: "MIT",
    language: "TypeScript",
    languageColor: "#3178c6",
    topics: ["typescript", "api"],
    commitCount: 120,
    hasReadme: true,
    releasesCount: 3,
    size: 100,
    defaultBranch: "main",
    ...overrides,
  };
}

const DAY = 86_400_000;

describe("analyzeRepository", () => {
  it("scores a complete repository at 100% grade A", () => {
    const report = analyzeRepository(makeRepo());
    expect(report.percent).toBe(100);
    expect(report.grade).toBe("A");
    expect(report.factors.reduce((sum, f) => sum + f.points, 0)).toBe(106);
  });

  it("awarded points never exceed each factor's max", () => {
    const report = analyzeRepository(makeRepo({ stars: 10_000 }));
    for (const factor of report.factors) {
      expect(factor.points).toBeLessThanOrEqual(factor.max);
    }
  });

  it("scores a bare repository at grade F", () => {
    const report = analyzeRepository(
      makeRepo({
        description: null,
        homepageUrl: null,
        stars: 0,
        forks: 0,
        topics: [],
        license: null,
        commitCount: 0,
        hasReadme: false,
        releasesCount: 0,
        pushedAt: "2020-01-01T00:00:00Z",
      })
    );
    expect(report.factors.every((f) => f.points === 0)).toBe(true);
    expect(report.percent).toBe(0);
    expect(report.grade).toBe("F");
  });

  it("marks recent activity only within 90 days", () => {
    const recent = analyzeRepository(makeRepo({ pushedAt: new Date(Date.now() - 10 * DAY).toISOString() }));
    expect(recent.factors.find((f) => f.key === "recentActivity")?.points).toBeGreaterThan(0);

    const stale = analyzeRepository(
      makeRepo({ pushedAt: new Date(Date.now() - 100 * DAY).toISOString() })
    );
    expect(stale.factors.find((f) => f.key === "recentActivity")?.points).toBe(0);
  });

  it("caps the stars bonus at 10 extra points", () => {
    const modest = analyzeRepository(makeRepo({ stars: 10 }));
    const capped = analyzeRepository(makeRepo({ stars: 25 }));
    const huge = analyzeRepository(makeRepo({ stars: 500 }));
    const stars = (r: typeof modest) => r.factors.find((f) => f.key === "stars")?.points ?? 0;
    expect(stars(huge)).toBe(stars(capped));
    expect(stars(capped)).toBe(20);
    expect(stars(modest)).toBe(14);
  });

  describe("grade bands", () => {
    const band = (percent: number): QualityGrade => {
      // Construct a repo whose score lands exactly on `percent` by scaling stars
      const max = 106;
      const target = Math.round((percent / 100) * max);
      const report = analyzeRepository(
        makeRepo({
          hasReadme: target >= 20,
          homepageUrl: target >= 40 ? "https://x.dev" : null,
          description: target >= 50 ? "desc" : null,
          stars: target >= 60 ? 1 : 0,
          topics: target >= 65 ? ["a"] : [],
          license: target >= 70 ? "MIT" : null,
          forks: target >= 73 ? 1 : 0,
          commitCount: target >= 78 ? 31 : 0,
          releasesCount: target >= 81 ? 1 : 0,
        })
      );
      return report.grade;
    };
    it("maps percentages to A–F", () => {
      expect(band(80)).toBe("A");
      expect(band(60)).toBe("B");
      expect(band(40)).toBe("C");
      expect(band(20)).toBe("D");
      expect(band(10)).toBe("F");
    });
  });

  describe("readme signals", () => {
    it("detects badges, sections, CI and tests mentions", () => {
      const readme = [
        "![CI](https://img.shields.io/badge/ci-passing-brightgreen)",
        "## Usage",
        "### Examples",
        "CI runs with GitHub Actions.",
        "Tests are written with vitest and coverage is 90%.",
      ].join("\n");
      const signals = analyzeRepository(makeRepo(), readme).readmeSignals;
      expect(signals).not.toBeNull();
      expect(signals?.hasBadges).toBe(true);
      expect(signals?.hasSections).toBe(true);
      expect(signals?.mentionsCi).toBe(true);
      expect(signals?.mentionsTests).toBe(true);
      expect(signals?.length).toBeGreaterThan(0);
    });

    it("returns null signals without readme content", () => {
      expect(analyzeRepository(makeRepo(), null).readmeSignals).toBeNull();
    });

    it("readme content never changes the score", () => {
      const base = analyzeRepository(makeRepo());
      const withReadme = analyzeRepository(makeRepo(), "# Big readme with badges and tests\n");
      expect(withReadme.percent).toBe(base.percent);
    });
  });
});

describe("scoreRepository (legacy API parity)", () => {
  it("produces the same numeric score as the factor sum", () => {
    const repo = makeRepo();
    const report = analyzeRepository(repo);
    const { score, breakdown } = scoreRepository(repo);
    expect(score).toBe(report.factors.reduce((sum, f) => sum + f.points, 0));
    for (const factor of report.factors) {
      if (factor.points > 0) expect(breakdown[factor.key]).toBe(factor.points);
      else expect(breakdown[factor.key]).toBeUndefined();
    }
  });

  it("scores a minimal repo as 0 with an empty breakdown", () => {
    const { score, breakdown } = scoreRepository(
      makeRepo({
        description: null,
        homepageUrl: null,
        stars: 0,
        forks: 0,
        topics: [],
        license: null,
        commitCount: 0,
        hasReadme: false,
        releasesCount: 0,
        pushedAt: null,
      })
    );
    expect(score).toBe(0);
    expect(Object.keys(breakdown)).toHaveLength(0);
  });
});

describe("matchesIgnorePattern", () => {
  it("flags playground-looking repository names", () => {
    for (const name of ["test-thing", "demo-app", "learning-react", "playground", "old-project", "notes", "sandbox"]) {
      expect(matchesIgnorePattern(name), name).toBe(true);
    }
  });

  it("allows real project names", () => {
    for (const name of ["portfolio", "ecommerce-api", "My-Website", "restaurant-app"]) {
      expect(matchesIgnorePattern(name), name).toBe(false);
    }
  });

  it("flags course work: warm-ups, exercises, tutorials and answer keys", () => {
    for (const name of [
      "warm_up1",
      "warm_up_exercise",
      "warm-up-exercise",
      "exercice-en-c",
      "tp3",
      "tp-02",
      "mini-projet-2",
      "debriefing-php-",
      "yassir-sas-2025_correction",
      "wolf_day_hackathon",
      "live_coding_transfer_learning",
      "gestion-airoport",
      "gestion_contact",
      "python-tutorial",
    ]) {
      expect(matchesIgnorePattern(name), name).toBe(true);
    }
  });

  it("flags superseded portfolio versions but not the live one", () => {
    for (const name of ["Portfolio1", "Portfolio-yassir"]) {
      expect(matchesIgnorePattern(name), name).toBe(true);
    }
    expect(matchesIgnorePattern("auto-update-portfolio")).toBe(false);
  });

  it("keeps the projects that carry a demo or real depth", () => {
    for (const name of [
      "smart_movies",
      "sante_mentale_Prediction-",
      "MRI_class_DL",
      "Classification_images_Deep_Learning",
      "Prediction_Prix_Immobilier-",
      "MediCare-V2",
      "brigade-api",
      "plate_recommendations",
      "NOVA-HIGHT-SCHOOL",
    ]) {
      expect(matchesIgnorePattern(name), name).toBe(false);
    }
  });
});
