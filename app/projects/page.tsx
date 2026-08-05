import type { Metadata } from "next";
import { site } from "@/config/site";
import { getCachedVisibleProjects } from "@/lib/projects";
import { ProjectsExplorer } from "@/components/projects/projects-explorer";
import { Reveal } from "@/components/motion";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "All Projects",
  description: `Explore all of ${site.name}'s open-source projects — searchable, filterable and sorted by stars, activity or name.`,
  openGraph: {
    title: `Projects · ${site.name}`,
    description: `Explore all of ${site.name}'s open-source projects.`,
  },
};

export default async function ProjectsPage() {
  const projects = await getCachedVisibleProjects();

  return (
    <div className="relative py-24 sm:py-28">
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-72 w-[42rem] max-w-full -translate-x-1/2 rounded-full bg-violet-500/10 blur-[120px]"
        aria-hidden
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="mb-12">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">All Projects</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Every useful repository from my GitHub, selected automatically by the scoring engine.
            Search, filter by language, and sort the way you like.
          </p>
        </Reveal>

        <Reveal delay={0.1}>
          <ProjectsExplorer projects={projects} />
        </Reveal>
      </div>
    </div>
  );
}
