export type NavItem = {
  label: string;
  href: string;
};

/**
 * Site-wide configuration.
 * Personal details can be overridden with environment variables:
 * GITHUB_USERNAME, EMAIL, LINKEDIN, TWITTER, RESUME_URL.
 */
export const site = {
  name: "Yassir Lazreq",
  monogram: "YL",
  title: "Full-Stack Software Engineer",
  headline:
    "I build fast, accessible and delightful web experiences — from pixel-perfect interfaces to resilient backends.",
  shortBio:
    "Full-stack engineer crafting production-grade products with Next.js, TypeScript and modern cloud infrastructure.",
  bio: [
    "I'm a full-stack software engineer who loves turning complex problems into simple, elegant software. My work spans modern web applications, developer tooling, and cloud infrastructure — always obsessed with performance, design detail and developer experience.",
    "When I'm not shipping code, I explore new technologies, contribute to open source, and write about what I learn. Everything you see on this site is generated live from my GitHub — no manual maintenance.",
  ],
  location: "Algeria",
  availability: "Open to new opportunities",
  keywords: [
    "full-stack developer",
    "software engineer",
    "next.js",
    "react",
    "typescript",
    "node.js",
    "open source",
  ],

  githubUsername: process.env.GITHUB_USERNAME ?? "yassir-lazreq",
  email: process.env.EMAIL ?? "hello@yassirlazreq.com",
  linkedin: process.env.LINKEDIN ?? "https://www.linkedin.com/in/yassir-lazreq",
  twitter: process.env.TWITTER ?? "https://x.com/yassirlazreq",
  resumeUrl: process.env.RESUME_URL ?? "/resume.pdf",

  nav: [
    { label: "Projects", href: "/projects" },
    { label: "Stats", href: "/stats" },
    { label: "Experience", href: "/#experience" },
    { label: "Contact", href: "/#contact" },
  ] as NavItem[],

  revalidateSeconds: Number(process.env.REVALIDATE_SECONDS ?? 3600),
  showForks: process.env.SHOW_FORKS === "true",
} as const;

export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export type Site = typeof site;
