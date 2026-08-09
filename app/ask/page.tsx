import type { Metadata } from "next";
import { getContact, getProfile, getResume, getSEO, getSocials } from "@/lib/config";
import { getCachedVisibleProjects } from "@/lib/projects";
import { AskPage } from "@/components/assistant/ask-page";
import type { AskMode, AssistantProject, AssistantSite } from "@/components/assistant/assistant-data";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const profile = getProfile();
  const seo = getSEO();
  const description = `Ask Yassir — an AI assistant that answers questions about ${profile.name}'s skills, projects, experience, education and contact, grounded in the real portfolio data.`;
  return {
    title: "AI assistant",
    description,
    alternates: { canonical: "/ask" },
    openGraph: { type: "website", url: "/ask", description },
    robots: { index: !seo.noindex, follow: true },
  };
}

export default async function AskRoute() {
  const initialMode: AskMode = "explore";

  const profile = getProfile();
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