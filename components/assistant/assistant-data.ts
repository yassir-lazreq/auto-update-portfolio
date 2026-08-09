/**
 * Shared client-side types + link-safety utilities for the "Ask Yassir"
 * assistant. Only strictly public portfolio data travels to the browser:
 * names, slugs, and public contact/CV/GitHub links — never AI keys or
 * configuration internals.
 */

export type AssistantProject = { name: string; slug: string };

export type AssistantSite = {
  name: string;
  title: string;
  githubUrl: string;
  email: string;
  linkedin: string | null;
  resumeUrl: string | null;
};

export type AskMode = "explore" | "recruiter";

export const SUGGESTIONS: Record<AskMode, { label: string; question: string }[]> = {
  explore: [
    { label: "Tech stack", question: "What technologies does Yassir use?" },
    { label: "Best projects", question: "Which are Yassir's best projects?" },
    { label: "Experience", question: "Tell me about Yassir's experience." },
    { label: "Backend projects", question: "Show me Yassir's best backend projects." },
    { label: "Contact Yassir", question: "How can I contact Yassir?" },
  ],
  recruiter: [
    { label: "Hiring summary", question: "Give me a 30-second hiring summary of Yassir." },
    { label: "Strongest skills", question: "What are Yassir's strongest technical skills?" },
    { label: "Role fit", question: "Is Yassir a good fit for a full-stack developer role?" },
    { label: "Relevant projects", question: "Show me Yassir's most relevant projects for a developer role." },
  ],
};

export const MODE_LABELS: Record<AskMode, { label: string; hint: string }> = {
  explore: { label: "Explore", hint: "General questions about Yassir" },
  recruiter: { label: "Recruiter", hint: "Hiring-focused answers" },
};

/**
 * Strip links the model could invent: only portfolio-relative paths, the
 * site's own email/domain, GitHub, and LinkedIn stay. Everything else is
 * rendered as plain text.
 */
export function safeAssistantMarkdown(text: string, site: AssistantSite): string {
  const githubHost = "github.com";
  const linkedinHost = site.linkedin ? new URL(site.linkedin).hostname : null;

  return text.replace(/\[([^\]]*)\]\(([^)]*)\)/g, (match, label: string, url: string) => {
    const trimmed = url.trim();
    let allowed = false;
    if (trimmed.startsWith("/") || trimmed.startsWith("#")) allowed = true;
    else if (trimmed.startsWith(`mailto:${site.email}`)) allowed = true;
    else if (trimmed.startsWith("mailto:")) allowed = false;
    else {
      try {
        const { hostname } = new URL(trimmed);
        if (hostname === githubHost || hostname.endsWith(`.${githubHost}`)) allowed = true;
        if (linkedinHost && hostname === linkedinHost) allowed = true;
      } catch {
        // not a parseable URL — strip
      }
    }
    return allowed ? match : label;
  });
}

export type AssistantAction = {
  label: string;
  href: string;
  external?: boolean;
};

/**
 * Actions surfaced under an assistant reply: links to the projects it
 * mentions (exact names only), plus GitHub / CV / contact. No arbitrary URLs.
 */
export function buildAssistantActions(
  reply: string,
  projects: AssistantProject[],
  site: AssistantSite
): AssistantAction[] {
  const actions: AssistantAction[] = [];
  const lowered = reply.toLowerCase();

  for (const project of projects) {
    if (lowered.includes(project.name.toLowerCase())) {
      actions.push({ label: `View ${project.name}`, href: `/projects/${project.slug}` });
    }
  }
  actions.push({ label: "View GitHub", href: site.githubUrl, external: true });
  if (site.resumeUrl) actions.push({ label: "Download CV", href: site.resumeUrl, external: true });
  actions.push({ label: "Contact Yassir", href: `mailto:${site.email}` });

  return actions.slice(0, 6);
}