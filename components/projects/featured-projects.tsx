import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Project } from "@/lib/types";
import { Stagger, StaggerItem } from "@/components/motion";
import { ProjectCard } from "@/components/projects/project-card";

export function FeaturedProjects({ projects }: { projects: Project[] }) {
  if (projects.length === 0) return null;
  return (
    <section id="projects" className="relative scroll-mt-24 py-24">
      <div
        className="pointer-events-none absolute right-0 top-1/4 size-[26rem] rounded-full bg-indigo-500/10 blur-[140px]"
        aria-hidden
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-[0.2em] text-primary">
              <span className="h-px w-6 bg-primary/50" />
              Featured projects
            </span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              What I&apos;ve been building
            </h2>
            <p className="mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
              Selected automatically from my GitHub — scored by documentation, activity, stars and
              more. No manual curation needed.
            </p>
          </div>
          <Link
            href="/projects"
            className="group inline-flex items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:text-primary/80"
          >
            View all projects
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        <Stagger className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <StaggerItem key={project.name}>
              <ProjectCard project={project} className="h-full" />
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
