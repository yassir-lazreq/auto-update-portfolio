import type { Metadata } from "next";
import { getProfile, siteUrl } from "@/lib/config";
import { getCachedVisibleProjects } from "@/lib/projects";
import { getTranslator } from "@/lib/i18n/server";
import { ProjectsExplorer } from "@/components/projects/projects-explorer";
import { Reveal } from "@/components/motion";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getTranslator();
  return {
    title: t("projects.metaTitle"),
    description: t("projects.metaDescription", { name: getProfile(locale).name }),
    alternates: {
      canonical: "/projects",
    },
    openGraph: {
      type: "website",
      url: `${siteUrl}/projects`,
    },
  };
}

export default async function ProjectsPage() {
  const { locale, t } = await getTranslator();
  const projects = await getCachedVisibleProjects();
  const name = getProfile(locale).name;

  const itemListLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: t("projects.allProjectsBy", { name }),
    itemListElement: projects.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: p.name,
      url: `${siteUrl}/projects/${p.slug}`,
      description: p.description ?? undefined,
    })),
  };

  return (
    <div className="relative py-24 sm:py-28">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListLd).replace(/</g, "\\u003c") }}
      />
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-72 w-[42rem] max-w-full -translate-x-1/2 rounded-full bg-primary/10 blur-[150px]"
        aria-hidden
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="mb-12">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{t("projects.title")}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            {t("projects.pageDescription")}
          </p>
        </Reveal>

        <Reveal delay={0.1}>
          <ProjectsExplorer projects={projects} />
        </Reveal>
      </div>
    </div>
  );
}
