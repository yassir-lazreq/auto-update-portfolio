export type ExperienceItem = {
  role: string;
  company: string;
  companyUrl?: string;
  period: string;
  location?: string;
  current?: boolean;
  description: string;
  stack: string[];
};

export const experience: ExperienceItem[] = [
  {
    role: "Full-Stack Software Engineer",
    company: "Freelance",
    period: "2024 — Present",
    location: "Remote",
    current: true,
    description:
      "Designing and shipping production web applications for clients — from e-commerce platforms to SaaS dashboards. Own everything from architecture and CI/CD to pixel-level polish.",
    stack: ["Next.js", "TypeScript", "Node.js", "PostgreSQL", "AWS", "Docker"],
  },
  {
    role: "Frontend Developer",
    company: "Open Source",
    period: "2023 — 2024",
    location: "Remote",
    description:
      "Built and maintained open-source libraries and developer tools. Focused on DX, documentation, and performance optimizations used by thousands of developers.",
    stack: ["React", "TypeScript", "Vite", "Vitest"],
  },
  {
    role: "Software Engineering Student",
    company: "University",
    period: "2021 — 2024",
    location: "Algeria",
    description:
      "Studied computer science while building real products on the side — learning by shipping, from algorithmic foundations to distributed systems.",
    stack: ["Algorithms", "Databases", "OS", "Networks"],
  },
];
