"use client";

import Link from "next/link";
import { ArrowUpRight, Bookmark, ExternalLink, Forklift, Star } from "lucide-react";
import type { Project } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { formatNumber } from "@/lib/utils";
import { ProjectCover } from "@/components/projects/project-cover";
import { TimeAgo } from "@/components/time-ago";
import { Badge } from "@/components/ui/badge";

export function ProjectCard({
  project,
  className,
}: {
  project: Project;
  className?: string;
}) {
  const { t } = useI18n();
  const demoUrl = project.override.demo ?? project.showcase?.demoUrl ?? project.homepage;
  const capture =
    project.showcase?.status === "screenshot"
      ? { label: t("card.liveCapture"), title: t("card.liveCaptureTitle") }
      : project.showcase?.status === "readme_image"
        ? { label: t("card.readmeCapture"), title: t("card.readmeCaptureTitle") }
        : null;

  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/40 hover:shadow-xl hover:shadow-primary/10 ${className ?? ""}`}
    >
      <Link
        href={`/projects/${project.slug}`}
        className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={t("card.openProject", { name: project.name })}
      >
        <ProjectCover
          name={project.name}
          description={project.description}
          cover={project.cover}
          languageColor={project.languageColor}
          language={project.language}
          topics={project.topics}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        {capture && (
          <span
            title={capture.title}
            className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/55 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-white/90 backdrop-blur-sm"
          >
            <span
              className={`size-1.5 rounded-full ${project.showcase?.status === "screenshot" ? "bg-emerald-400" : "bg-amber-300"}`}
              aria-hidden
            />
            {capture.label}
          </span>
        )}
        <ArrowUpRight className="absolute right-4 top-4 size-5 text-white opacity-0 transition-all duration-300 group-hover:opacity-100" />
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/projects/${project.slug}`} className="min-w-0">
            <h3 className="truncate font-semibold tracking-tight transition-colors group-hover:text-primary">
              {project.name}
            </h3>
          </Link>
          {project.override.featured && (
            <span title={t("card.featured")}>
              <Bookmark className="size-4 shrink-0 fill-primary text-primary" />
            </span>
          )}
        </div>

        <p className="line-clamp-2 min-h-[2.5rem] text-sm leading-relaxed text-muted-foreground">
          {project.description ?? t("card.noDescription")}
        </p>

        {project.topics.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {project.topics.slice(0, 3).map((topic) => (
              <Badge key={topic} variant="soft" className="px-2 py-0 text-[11px]">
                {topic}
              </Badge>
            ))}
            {project.topics.length > 3 && (
              <Badge variant="muted" className="px-2 py-0 text-[11px]">
                +{project.topics.length - 3}
              </Badge>
            )}
          </div>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-3">
            {project.language && (
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span
                  className="size-2 rounded-full"
                  style={{ background: project.languageColor ?? "var(--muted-foreground)" }}
                  aria-hidden
                />
                {project.language}
              </span>
            )}
            <span className="inline-flex items-center gap-1" title={t("card.stars")}>
              <Star className="size-3.5" />
              <span className="tabular-nums">{formatNumber(project.stars)}</span>
            </span>
            <span className="inline-flex items-center gap-1" title={t("card.forks")}>
              <Forklift className="size-3.5" />
              <span className="tabular-nums">{formatNumber(project.forks)}</span>
            </span>
          </div>
          <span className="hidden sm:inline" title={t("card.lastUpdate")}>
            <TimeAgo iso={project.pushedAt} />
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/projects/${project.slug}`}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-border text-xs font-medium transition-all hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
          >
            {t("card.details")}
          </Link>
          <a
            href={project.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-border text-xs font-medium transition-all hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
            aria-label={t("card.openGithub", { name: project.name })}
          >
            {t("card.github")}
          </a>
          {demoUrl && (
            <a
              href={demoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-primary/10 text-xs font-medium text-primary transition-all hover:bg-primary hover:text-primary-foreground"
              aria-label={t("card.openDemo", { name: project.name })}
            >
              <ExternalLink className="size-3" />
              {t("card.demo")}
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
