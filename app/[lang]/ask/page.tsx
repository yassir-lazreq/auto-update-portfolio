import type { Metadata } from "next";
import { getContact, getProfile, getResume, getSEO, getSocials } from "@/lib/config";
import { getCachedVisibleProjects } from "@/lib/projects";
import { getTranslator } from "@/lib/i18n/server";
import { AskPage } from "@/components/assistant/ask-page";
import type { AskMode, AssistantProject, AssistantSite } from "@/components/assistant/assistant-data";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getTranslator();
  const profile = getProfile(locale);
  const seo = getSEO();
  const description = t("assistant.metaDescription", { name: profile.name });
  return {
    title: t("assistant.metaTitle"),
    description,
    alternates: { canonical: "/ask" },
    openGraph: { type: "website", url: "/ask", description },
    robots: { index: !seo.noindex, follow: true },
  };
}

export default async function AskRoute() {
  const initialMode: AskMode = "explore";

  const { locale } = await getTranslator();
  const profile = getProfile(locale);
  const contact = getContact();
  const socials = getSocials();
  const resume = getResume();
  const projects = await getCachedVisibleProjects().catch(() => []);

  const site: AssistantSite = {
    name: profile.name,
    title: profile.title,
    githubUrl: `https://github.com/${profile.githubUsername}`,
    email: contact.email,
    linkedin: socials.linkedin ?? null,
    resumeUrl: resume.url,
  };
  const projectLinks: AssistantProject[] = projects.map((p) => ({
    name: p.name,
    slug: p.slug,
  }));

  return <AskPage site={site} projects={projectLinks} initialMode={initialMode} />;
}
