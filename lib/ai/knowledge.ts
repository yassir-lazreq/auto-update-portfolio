import { getContact, getEducation, getExperience, getProfile, getResume, getSocials } from "@/lib/config";
import { getVisibleProjects } from "@/lib/projects";
import { getUser } from "@/lib/sync";
import { skillCategories } from "@/content/skills";
import type { Project } from "@/lib/types";

/**
 * The "Ask Yassir" knowledge layer.
 *
 * Everything the assistant knows comes from the portfolio's existing data
 * sources — private configuration, content modules, and the GitHub-synced
 * project list. Nothing is hardcoded here, and the layer never touches
 * secrets (API keys, tokens, passwords, admin data): it only reads the same
 * public getters the pages use. `buildPortfolioKnowledge` is a pure function
 * (deterministic, unit-testable); `loadPortfolioKnowledge` wires it to the
 * real loaders.
 */

export type KnowledgeProject = {
  name: string;
  slug: string;
  description: string | null;
  homepage: string | null;
  language: string | null;
  topics: string[];
  stars: number;
  forks: number;
  commits: number;
  isFeatured: boolean;
};

export type PortfolioKnowledge = {
  profile: {
    name: string;
    title: string;
    headline: string;
    shortBio: string;
    bio: string[];
    location: string;
    availability: string | null;
    githubUsername: string;
  };
  skills: { category: string; skills: string[] }[];
  experience: {
    role: string;
    company: string;
    period: string;
    location: string | null;
    current: boolean;
    description: string;
    stack: string[];
  }[];
  education: {
    degree: string;
    school: string;
    period: string;
    description: string;
  }[];
  projects: KnowledgeProject[];
  github: {
    login: string;
    followers: number;
    publicRepos: number;
    stars: number;
    forks: number;
    commits: number;
  } | null;
  contact: { email: string };
  resume: { available: boolean; url: string | null };
  links: { github: string; linkedin: string | null };
};

type Material = {
  profile: ReturnType<typeof getProfile>;
  skills: { category: string; skills: string[] }[];
  experience: ReturnType<typeof getExperience>;
  education: ReturnType<typeof getEducation>;
  projects: Project[];
  github: NonNullable<PortfolioKnowledge["github"]> | null;
  contact: { email: string };
  resume: { available: boolean; url: string | null };
  socials: ReturnType<typeof getSocials>;
};

const MAX_PROFILE_BIO_LENGTH = 800;
const MAX_DESCRIPTION_LENGTH = 400;
const MAX_PROJECTS = 200;
const MAX_EXPERIENCE = 20;
const MAX_EDUCATION = 12;
const MAX_CTX_CHARS = 18_000;

function clamp(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}

/** Pure builder — deterministic and unit-testable without touching the filesystem. */
export function buildPortfolioKnowledge(material: Material): PortfolioKnowledge {
  return {
    profile: {
      name: material.profile.name,
      title: material.profile.title,
      headline: material.profile.headline,
      shortBio: material.profile.shortBio,
      bio: material.profile.bio,
      location: material.profile.location,
      availability: material.profile.availability ?? null,
      githubUsername: material.profile.githubUsername,
    },
    skills: material.skills,
    experience: material.experience.slice(0, MAX_EXPERIENCE).map((e) => ({
      role: e.role,
      company: e.company,
      period: e.period,
      location: e.location ?? null,
      current: e.current,
      description: clamp(e.description, MAX_DESCRIPTION_LENGTH),
      stack: e.stack.slice(0, 30),
    })),
    education: material.education.slice(0, MAX_EDUCATION).map((e) => ({
      degree: e.degree,
      school: e.school,
      period: e.period,
      description: clamp(e.description, MAX_DESCRIPTION_LENGTH),
    })),
    projects: material.projects.slice(0, MAX_PROJECTS).map((p) => ({
      name: p.name,
      slug: p.slug,
      description: p.description ? clamp(p.description, MAX_DESCRIPTION_LENGTH) : null,
      homepage: p.homepage,
      language: p.language,
      topics: p.topics.slice(0, 12),
      stars: p.stars,
      forks: p.forks,
      commits: p.commitCount,
      isFeatured: p.isFeatured,
    })),
    github: material.github,
    contact: material.contact,
    resume: material.resume,
    links: {
      github: `https://github.com/${material.profile.githubUsername}`,
      linkedin: material.socials.linkedin ?? null,
    },
  };
}

/** Compile the knowledge into the prompt context block. Pure — testable. */
export function renderContext(knowledge: PortfolioKnowledge): string {
  const profile = Object.entries({
    name: knowledge.profile.name,
    title: knowledge.profile.title,
    headline: knowledge.profile.headline,
    bio: clamp(knowledge.profile.bio.join(" "), MAX_PROFILE_BIO_LENGTH),
    location: knowledge.profile.location,
    availability: knowledge.profile.availability,
  })
    .filter(([, value]) => Boolean(value))
    .map(([key, value]) => `- ${key}: ${value}`)
    .join("\n");

  const skills = knowledge.skills
    .map((c) => `${c.category}: ${c.skills.join(", ")}`)
    .join("\n");

  const experience = knowledge.experience
    .map(
      (e) =>
        `- ${e.role} @ ${e.company} (${e.period}${e.location ? `, ${e.location}` : ""}${e.current ? ", current" : ""})\n  ${e.description}${e.stack.length > 0 ? `\n  stack: ${e.stack.join(", ")}` : ""}`
    )
    .join("\n");

  const education = knowledge.education
    .map((e) => `- ${e.degree}, ${e.school} (${e.period}) — ${e.description}`)
    .join("\n");

  const projects = knowledge.projects
    .map(
      (p) =>
        `- ${p.name} (${p.language || "unknown language"}${p.isFeatured ? " · featured" : ""})\n  ${p.description || "No description provided."}\n  topics: ${p.topics.join(", ") || "—"} · ${p.stars} stars · ${p.forks} forks · ${p.commits} commits`
    )
    .join("\n");

  const github = knowledge.github
    ? `followers: ${knowledge.github.followers} · public repos: ${knowledge.github.publicRepos} · total stars: ${knowledge.github.stars} · total forks: ${knowledge.github.forks} · total commits: ${knowledge.github.commits}`
    : null;

  const contact = [
    `- email: ${knowledge.contact.email}`,
    knowledge.resume.available ? `- resume: ${knowledge.resume.url}` : null,
    `- github: ${knowledge.links.github}`,
    knowledge.links.linkedin ? `- linkedin: ${knowledge.links.linkedin}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  return [
    `# Portfolio context for ${knowledge.profile.name}`,
    `## Profile\n${profile}`,
    `## Skills\n${skills || "No skills declared."}`,
    `## Experience\n${experience || "No experience entries."}`,
    `## Education\n${education || "No education entries."}`,
    `## Projects\n${projects || "No projects available."}`,
    github ? `## GitHub\n${github}` : null,
    `## Contact & CV\n${contact}`,
  ]
    .filter((section): section is string => Boolean(section))
    .join("\n\n");
}

/**
 * Server-side loader: gather everything from the portfolio's public sources.
 * Every section is best-effort — a failing getter must never break the chat.
 */
export async function loadPortfolioKnowledge(): Promise<{
  knowledge: PortfolioKnowledge;
  ctx: string;
}> {
  const profile = getProfile();
  const skills = skillCategories.map((c) => ({
    category: c.title,
    skills: c.skills.map((s) => s.name),
  }));

  const [experience, education, socials, contact, resume, projects, user] = await Promise.all([
    Promise.resolve(getExperience()),
    Promise.resolve(getEducation()),
    Promise.resolve(getSocials()),
    Promise.resolve(getContact()),
    Promise.resolve(getResume()),
    getVisibleProjects().catch(() => [] as Project[]),
    getUser().catch(() => null),
  ]);

  const knowledge = buildPortfolioKnowledge({
    profile,
    skills,
    experience,
    education,
    projects,
    github: user
      ? {
          login: user.login,
          followers: user.followers,
          publicRepos: user.publicRepos,
          stars: user.totalStars,
          forks: user.totalForks,
          commits: user.totalCommits,
        }
      : null,
    contact,
    resume: { available: resume.exists, url: resume.url },
    socials,
  });

  const ctx = clamp(renderContext(knowledge), MAX_CTX_CHARS);
  return { knowledge, ctx };
}

/** Find the current project by slug (used for page-context questions). */
export function getKnowledgeProject(
  knowledge: PortfolioKnowledge,
  slug: string
): KnowledgeProject | null {
  return knowledge.projects.find((p) => p.slug === slug) ?? null;
}