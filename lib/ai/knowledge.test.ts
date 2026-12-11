import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildPortfolioKnowledge,
  getKnowledgeProject,
  loadPortfolioKnowledge,
  renderContext,
  type PortfolioKnowledge,
} from "@/lib/ai/knowledge";
import type { Project } from "@/lib/types";

vi.mock("next/cache", () => ({
  unstable_cache: <T>(fn: T) => fn,
}));

vi.mock("@/lib/projects", () => ({
  getVisibleProjects: vi.fn().mockResolvedValue([] as Project[]),
}));

vi.mock("@/lib/sync", () => ({
  getUser: vi.fn().mockResolvedValue(null),
}));

function project(partial: Partial<Project> = {}): Project {
  return {
    name: "alpha-app",
    slug: "alpha-app",
    description: "An alpha app.",
    homepage: null,
    url: "https://github.com/johndoe/alpha-app",
    stars: 42,
    forks: 7,
    watchers: 5,
    openIssues: 0,
    language: "TypeScript",
    languageColor: "#3178c6",
    topics: ["web", "api"],
    license: "MIT",
    createdAt: "2023-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
    pushedAt: "2024-01-01T00:00:00Z",
    isArchived: false,
    isFork: false,
    hasReadme: true,
    commitCount: 120,
    hasReleases: true,
    releasesCount: 3,
    size: 1200,
    defaultBranch: "main",
    score: 85,
    breakdown: {},
    autoVisible: true,
    visibility: ["scored"],
    override: {
      featured: false,
      pinned: false,
      hidden: false,
      forceVisible: false,
      cover: null,
      customDescription: null,
      demo: null,
      order: 0,
    },
    isFeatured: false,
    isVisible: true,
    cover: null,
    showcase: null,
    ...partial,
  };
}

const material = {
  profile: {
    name: "Ada Mace",
    title: "Full-Stack Engineer",
    headline: "I build things.",
    shortBio: "Engineer.",
    bio: ["First paragraph.", "Second paragraph."],
    location: "London",
    availability: "Open to work",
    githubUsername: "ada-mace",
  },
  skills: [
    { category: "Languages", skills: ["TypeScript", "Python"] },
    { category: "Backend", skills: ["Node.js"] },
  ],
  experience: [
    {
      role: "Senior Engineer",
      company: "Acme",
      period: "2022 — now",
      location: "London",
      current: true,
      description: "Built things.",
      stack: ["Node.js", "AWS"],
    },
  ],
education: [
    {
      degree: "MSc Computer Science",
      school: "UCL",
      period: "2018-2020",
      location: "London",
      current: false,
      description: "Thesis on distributed systems.",
    },
  ],
  projects: [project()],
  github: null,
  contact: { email: "ada@example.com" },
  resume: { available: true, url: "/api/resume" },
  socials: { linkedin: "https://www.linkedin.com/in/ada-mace" },
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("buildPortfolioKnowledge", () => {
  it("maps the material into the knowledge shape", () => {
    const knowledge = buildPortfolioKnowledge(material);
    expect(knowledge.profile.name).toBe("Ada Mace");
    expect(knowledge.profile.bio).toEqual(["First paragraph.", "Second paragraph."]);
    expect(knowledge.profile.availability).toBe("Open to work");
    expect(knowledge.skills[0]).toEqual({ category: "Languages", skills: ["TypeScript", "Python"] });
    expect(knowledge.experience[0]).toMatchObject({
      role: "Senior Engineer",
      company: "Acme",
      current: true,
    });
    expect(knowledge.education[0].school).toBe("UCL");
    expect(knowledge.projects[0]).toMatchObject({
      name: "alpha-app",
      slug: "alpha-app",
      commits: 120,
      stars: 42,
    });
    expect(knowledge.github).toBeNull();
    expect(knowledge.links.github).toBe("https://github.com/ada-mace");
    expect(knowledge.links.linkedin).toBe("https://www.linkedin.com/in/ada-mace");
    expect(knowledge.resume).toEqual({ available: true, url: "/api/resume" });
  });

  it("clamps long descriptions in the knowledge build", () => {
    const long = "x".repeat(600);
    const knowledge = buildPortfolioKnowledge({
      ...material,
      experience: [
        {
          role: "Engineer",
          company: "Acme",
          period: "2020-2021",
          current: false,
          description: long,
          stack: [],
        },
      ],
      projects: [project({ description: long })],
    });
    expect(knowledge.experience[0].description.length).toBeLessThanOrEqual(401);
    expect(knowledge.experience[0].description.endsWith("…")).toBe(true);
    expect(knowledge.projects[0].description?.length).toBeLessThanOrEqual(401);
  });

  it("caps the number of experience, education and project entries", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      role: `Role ${i}`,
      company: "Acme",
      period: "2024",
      current: false,
      description: "Work.",
      stack: [],
    }));
    const manyProjects = Array.from({ length: 210 }, (_, i) =>
      project({ name: `repo-${i}`, slug: `repo-${i}` })
    );
    const knowledge = buildPortfolioKnowledge({
      ...material,
      experience: many,
      projects: manyProjects,
    });
    expect(knowledge.experience).toHaveLength(20);
    expect(knowledge.projects).toHaveLength(200);
  });
});

describe("renderContext", () => {
  it("emits every section with the real values", () => {
    const context = renderContext(buildPortfolioKnowledge(material));
    expect(context).toContain("## Profile");
    expect(context).toContain("name: Ada Mace");
    expect(context).toContain("## Skills");
    expect(context).toContain("Languages: TypeScript, Python");
    expect(context).toContain("## Experience");
    expect(context).toContain("Senior Engineer @ Acme");
    expect(context).toContain("## Education");
    expect(context).toContain("MSc Computer Science, UCL");
    expect(context).toContain("## Projects");
    expect(context).toContain("alpha-app (TypeScript)");
    expect(context).toContain("120 commits");
    expect(context).toContain("## Contact & CV");
    expect(context).toContain("email: ada@example.com");
    expect(context).toContain("resume: /api/resume");
    expect(context).toContain("github: https://github.com/ada-mace");
    expect(context).toContain("linkedin:");
  });

  it("omits the GitHub section when the user data is missing", () => {
    const context = renderContext(buildPortfolioKnowledge(material));
    expect(context).not.toContain("## GitHub");
  });

  it("includes the GitHub summary when present", () => {
    const context = renderContext(
      buildPortfolioKnowledge({
        ...material,
        github: {
          login: "ada-mace",
          followers: 9,
          publicRepos: 4,
          stars: 300,
          forks: 12,
          commits: 900,
        },
      })
    );
    expect(context).toContain("## GitHub");
    expect(context).toContain("followers: 9 · public repos: 4");
    expect(context).toContain("total commits: 900");
  });

  it("falls back when sections are empty", () => {
    const empty = buildPortfolioKnowledge({
      ...material,
      skills: [],
      experience: [],
      education: [],
      projects: [],
      resume: { available: false, url: null },
      socials: {},
    });
    const context = renderContext(empty);
    expect(context).toContain("No skills declared.");
    expect(context).toContain("No experience entries.");
    expect(context).toContain("No education entries.");
    expect(context).toContain("No projects available.");
    expect(context).not.toContain("resume:");
  });

  it("clamps the joined biography to the context limit", () => {
    const knowledge = buildPortfolioKnowledge({
      ...material,
      profile: { ...material.profile, bio: ["x".repeat(900)] },
    });
    const context = renderContext(knowledge);
    expect(context.length).toBeLessThan(18_000);
    expect(context).toContain("…");
  });
});

describe("getKnowledgeProject", () => {
  const knowledge: PortfolioKnowledge = buildPortfolioKnowledge({
    ...material,
    projects: [project({ name: "Alpha", slug: "alpha" }), project({ name: "Beta", slug: "beta" })],
  });

  it("finds a project by slug", () => {
    expect(getKnowledgeProject(knowledge, "alpha")?.name).toBe("Alpha");
  });

  it("returns null for unknown slugs", () => {
    expect(getKnowledgeProject(knowledge, "alpha-fake")).toBeNull();
  });
});

describe("loadPortfolioKnowledge", () => {
  it("returns knowledge and a clamped context", async () => {
    const { knowledge, ctx } = await loadPortfolioKnowledge();
    expect(knowledge.profile.name.length).toBeGreaterThan(0);
    expect(ctx).toContain("# Portfolio context");
    expect(ctx.length).toBeLessThanOrEqual(18_000);
  });
});