/**
 * Shared client-side types + link-safety utilities for the "Ask Yassir"
 * assistant. Only strictly public portfolio data travels to the browser:
 * names, slugs, and public contact/CV/GitHub links — never AI keys or
 * configuration internals.
 */

import type { Locale } from "@/lib/i18n/config";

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

type Suggestion = { label: string; question: string };

const SUGGESTIONS: Record<Locale, Record<AskMode, Suggestion[]>> = {
  en: {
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
      {
        label: "Role fit",
        question: "Is Yassir a good fit for a full-stack developer role?",
      },
      {
        label: "Relevant projects",
        question: "Show me Yassir's most relevant projects for a developer role.",
      },
    ],
  },
  fr: {
    explore: [
      { label: "Stack technique", question: "Quelles technologies Yassir utilise-t-il ?" },
      { label: "Meilleurs projets", question: "Quels sont les meilleurs projets de Yassir ?" },
      { label: "Expérience", question: "Parlez-moi de l'expérience de Yassir." },
      {
        label: "Projets backend",
        question: "Montrez-moi les meilleurs projets backend de Yassir.",
      },
      { label: "Contacter Yassir", question: "Comment contacter Yassir ?" },
    ],
    recruiter: [
      {
        label: "Résumé de recrutement",
        question: "Donnez-moi un résumé de 30 secondes du profil de Yassir.",
      },
      {
        label: "Compétences clés",
        question: "Quelles sont les compétences techniques les plus solides de Yassir ?",
      },
      {
        label: "Adéquation au poste",
        question: "Yassir est-il un bon candidat pour un poste de développeur full-stack ?",
      },
      {
        label: "Projets pertinents",
        question:
          "Montrez-moi les projets de Yassir les plus pertinents pour un poste de développeur.",
      },
    ],
  },
};

export function getSuggestions(locale: Locale, mode: AskMode): Suggestion[] {
  return SUGGESTIONS[locale][mode];
}

const MODE_LABELS: Record<Locale, Record<AskMode, { label: string; hint: string }>> = {
  en: {
    explore: { label: "Explore", hint: "General questions" },
    recruiter: { label: "Recruiter", hint: "Hiring-focused" },
  },
  fr: {
    explore: { label: "Explorer", hint: "Questions générales" },
    recruiter: { label: "Recruteur", hint: "Orienté recrutement" },
  },
};

export function getModeLabels(locale: Locale): Record<AskMode, { label: string; hint: string }> {
  return MODE_LABELS[locale];
}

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

const ACTION_LABELS: Record<
  Locale,
  {
    viewProject: (name: string) => string;
    viewGithub: string;
    downloadCv: string;
    contact: string;
  }
> = {
  en: {
    viewProject: (name) => `View ${name}`,
    viewGithub: "View GitHub",
    downloadCv: "Download CV",
    contact: "Contact Yassir",
  },
  fr: {
    viewProject: (name) => `Voir ${name}`,
    viewGithub: "Voir GitHub",
    downloadCv: "Télécharger le CV",
    contact: "Contacter Yassir",
  },
};

/**
 * Actions surfaced under an assistant reply: links to the projects it
 * mentions (exact names only), plus GitHub / CV / contact. No arbitrary URLs.
 */
export function buildAssistantActions(
  reply: string,
  projects: AssistantProject[],
  site: AssistantSite,
  locale: Locale = "en"
): AssistantAction[] {
  const labels = ACTION_LABELS[locale];
  const actions: AssistantAction[] = [];
  const lowered = reply.toLowerCase();

  for (const project of projects) {
    if (lowered.includes(project.name.toLowerCase())) {
      actions.push({ label: labels.viewProject(project.name), href: `/projects/${project.slug}` });
    }
  }
  actions.push({ label: labels.viewGithub, href: site.githubUrl, external: true });
  if (site.resumeUrl) actions.push({ label: labels.downloadCv, href: site.resumeUrl, external: true });
  actions.push({ label: labels.contact, href: `mailto:${site.email}` });

  return actions.slice(0, 6);
}
