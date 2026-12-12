import { describe, expect, it } from "vitest";
import type { RawRepo } from "@/lib/github";
import type { Overrides } from "@/lib/types";
import { toProject } from "@/lib/projects";

function makeRepo(overrides: Partial<RawRepo> = {}): RawRepo {
  return {
    name: "repo",
    description: "A useful repository",
    homepageUrl: "https://example.com",
    url: "https://github.com/user/repo",
    isArchived: false,
    isFork: false,
    isPrivate: false,
    stars: 25,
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

const OVERRIDES: Overrides = {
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

const reasons = (repo: RawRepo) => toProject(repo, OVERRIDES).visibility;

describe("toProject — empty repository signal", () => {
  it("does not hide a repository when the commit count is unknown", () => {
    // REST fallback: commitCount is 0 for every repo, which must not read as
    // "this repository has no commits" — that blanked the whole project list.
    const project = toProject(makeRepo({ commitCount: 0, commitCountKnown: false }), OVERRIDES);
    expect(reasons(makeRepo({ commitCount: 0, commitCountKnown: false }))).not.toContain("no commits");
    expect(project.commitCount).toBe(0);
  });

  it("hides a repository that GraphQL reports as empty", () => {
    expect(reasons(makeRepo({ commitCount: 0, commitCountKnown: true }))).toContain("no commits");
  });

  it("keeps repositories with commits visible either way", () => {
    expect(reasons(makeRepo({ commitCount: 12, commitCountKnown: true }))).not.toContain("no commits");
    expect(reasons(makeRepo({ commitCount: 12 }))).not.toContain("no commits");
  });
});
