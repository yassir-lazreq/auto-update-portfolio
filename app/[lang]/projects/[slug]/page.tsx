import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  ExternalLink,
  GitCommitHorizontal,
  GitFork,
  Globe,
  Package,
  Scale,
  Star,
  Users,
} from "lucide-react";
import { GithubIcon } from "@/components/icons";
import { getProfile, siteUrl } from "@/lib/config";
import { normalizeLocale } from "@/lib/i18n/config";
import { createTranslator } from "@/lib/i18n/dictionary";
import { getTranslator } from "@/lib/i18n/server";
import { languageColor, type RawRepo } from "@/lib/github";
import {
  getCommitActivity,
  getContributors,
  getLanguages,
  getLatestRelease,
  getReadme,
} from "@/lib/sync";
import { analyzeRepository } from "@/lib/scoring";
import { getCachedVisibleProjects, getProjectBySlug, resolveCover } from "@/lib/projects";
import { getAiSummary } from "@/lib/ai";
import { formatDate, formatNumber, stripMarkdown } from "@/lib/utils";
import { MarkdownViewer } from "@/components/projects/markdown-viewer";
import { TimeAgo } from "@/components/time-ago";
import { CommitChart, LanguageBars } from "@/components/projects/charts";
import { ViewCounter } from "@/components/projects/view-counter";
import { ProjectCover } from "@/components/projects/project-cover";
import { ProjectCard } from "@/components/projects/project-card";
import { QualityCard } from "@/components/projects/quality-card";
import { Reveal } from "@/components/motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const revalidate = 3600;

export async function generateStaticParams() {
  const projects = await getCachedVisibleProjects();
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}): Promise<Metadata> {
  const { slug, lang } = await params;
  const locale = normalizeLocale(lang);
  const t = createTranslator(locale);
  const project = await getProjectBySlug(slug);
  if (!project) return { title: t("detail.notFound") };
  const siteName = getProfile(locale).name;
  const description = stripMarkdown(
    project.description ?? t("detail.openSourceBy", { name: siteName }),
    160
  );
  const pageUrl = `${siteUrl}/projects/${project.slug}`;
  return {
    title: project.name,
    description,
    keywords: project.topics.slice(0, 10),
    alternates: {
      canonical: `/projects/${project.slug}`,
    },
    openGraph: {
      type: "article",
      description,
      url: pageUrl,
      images: [
        { url: `/projects/${project.slug}/opengraph-image`, width: 1200, height: 630, alt: `${project.name} — ${siteName}` },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: project.name,
      description,
      images: [`/projects/${project.slug}/opengraph-image`],
    },
  };
}

function Stat({ icon: Icon, label, value }: { icon: typeof Star; label: string; value: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div>
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="font-mono text-sm font-semibold tabular-nums">{value}</p>
      </div>
    </div>
  );
}

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { locale, t } = await getTranslator();
  const project = await getProjectBySlug(slug);
  if (!project || !project.isVisible) notFound();

  /**
   * Everything below is enrichment: a README, a chart, a generated summary.
   * None of it is worth a 500, so each source falls back to an empty value and
   * the failure is logged instead of taking the whole page down. Previously a
   * single upstream hiccup during an on-demand render turned the page into an
   * error response until the cache was repopulated.
   */
  const safe = async <T,>(label: string, fallback: T, run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (error) {
      console.error(`[project:${slug}] ${label} failed:`, error);
      return fallback;
    }
  };

  const readme = await safe("readme", null, () => getReadme(project.name));
  const [contributors, latestRelease, commitActivity, languages, cover, aiSummary, allProjects] =
    await Promise.all([
      safe("contributors", [], () => getContributors(project.name)),
      safe("release", null, () => getLatestRelease(project.name)),
      safe("activity", [], () => getCommitActivity(project.name)),
      safe("languages", {}, () => getLanguages(project.name)),
      safe("cover", null, () => resolveCover(project)),
      safe("summary", null, () => getAiSummary(project.name, readme)),
      getCachedVisibleProjects(),
    ]);

  const languageShares = Object.entries(languages)
    .map(([name, bytes]) => ({ name, bytes }))
    .sort((a, b) => b.bytes - a.bytes)
    .map(({ name, bytes }) => {
      const total = Object.values(languages).reduce((a, b) => a + b, 0) || 1;
      return {
        name,
        percent: Math.round((bytes / total) * 1000) / 10,
        color: languageColor(name),
      };
    });

  const related = allProjects
    .filter(
      (p) =>
        p.slug !== project.slug &&
        (p.language === project.language || p.topics.some((t) => project.topics.includes(t)))
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const demoUrl = project.override.demo ?? project.showcase?.demoUrl ?? project.homepage;

  const rawRepo: RawRepo = {
    name: project.name,
    description: project.description,
    homepageUrl: project.homepage,
    url: project.url,
    isArchived: project.isArchived,
    isFork: project.isFork,
    isPrivate: false,
    stars: project.stars,
    forks: project.forks,
    watchers: project.watchers,
    openIssues: project.openIssues,
    pushedAt: project.pushedAt,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    license: project.license,
    language: project.language,
    languageColor: project.languageColor,
    topics: project.topics,
    commitCount: project.commitCount,
    hasReadme: project.hasReadme,
    releasesCount: project.releasesCount,
    size: project.size,
    defaultBranch: project.defaultBranch,
  };
  const quality = analyzeRepository(rawRepo, readme);
  const primaryLanguage = languageShares[0]?.name ?? project.language ?? undefined;
  const pageUrl = `${siteUrl}/projects/${project.slug}`;
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: t("nav.home"), item: siteUrl },
      { "@type": "ListItem", position: 2, name: t("nav.projects"), item: `${siteUrl}/projects` },
      { "@type": "ListItem", position: 3, name: project.name, item: pageUrl },
    ],
  };
  const projectLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareSourceCode",
    name: project.name,
    description: stripMarkdown(project.description ?? "", 300) || t("detail.openSourceBy", { name: getProfile(locale).name }),
    url: pageUrl,
    codeRepository: project.url,
    programmingLanguage: primaryLanguage,
    keywords: project.topics.slice(0, 10),
    image: cover ?? undefined,
    dateCreated: project.createdAt,
    dateModified: project.updatedAt,
  };

  return (
    <div className="relative py-24 sm:py-28">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd).replace(/</g, "\\u003c") }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(projectLd).replace(/</g, "\\u003c") }}
      />
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-64 w-[44rem] max-w-full -translate-x-1/2 rounded-full bg-primary/10 blur-[150px]"
        aria-hidden
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal>
          <Link
            href="/projects"
            className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            {t("detail.allProjects")}
          </Link>
        </Reveal>

        <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
          <Reveal className="min-w-0 space-y-6">
            <ProjectCover
              name={project.name}
              description={project.description}
              cover={cover ?? project.cover}
              languageColor={project.languageColor}
              language={project.language}
              topics={project.topics}
              priority
              className="rounded-xl border border-border shadow-xl"
            />

            <div className="flex flex-wrap items-center gap-2">
              {project.topics.map((topic) => (
                <Badge key={topic} variant="soft">
                  {topic}
                </Badge>
              ))}
              {project.language && (
                <Badge variant="muted">
                  <span
                    className="size-1.5 rounded-full"
                    style={{ background: project.languageColor ?? "var(--muted-foreground)" }}
                    aria-hidden
                  />
                  {project.language}
                </Badge>
              )}
              {project.license && (
                <Badge variant="muted">
                  <Scale className="size-3" />
                  {project.license}
                </Badge>
              )}
            </div>
          </Reveal>

          <div className="min-w-0 space-y-6">
            <Reveal delay={0.05}>
              <h1 className="wrap-anywhere text-3xl font-bold tracking-tight sm:text-4xl">{project.name}</h1>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {project.description ?? t("card.noDescription")}
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <Button asChild variant="gradient">
                  <a href={project.url} target="_blank" rel="noopener noreferrer">
                    <GithubIcon />
                    {t("detail.viewGithub")}
                  </a>
                </Button>
                {demoUrl && (
                  <Button asChild variant="outline">
                    <a href={demoUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink />
                      {t("detail.liveDemo")}
                    </a>
                  </Button>
                )}
              </div>
            </Reveal>

            <Reveal delay={0.1}>
              <Card className="grid grid-cols-2 gap-x-6 gap-y-5 p-6 sm:grid-cols-3">
                <Stat icon={Star} label={t("card.stars")} value={formatNumber(project.stars)} />
                <Stat icon={GitFork} label={t("card.forks")} value={formatNumber(project.forks)} />
                <Stat icon={Users} label={t("detail.watchers")} value={formatNumber(project.watchers)} />
                <Stat
                  icon={GitCommitHorizontal}
                  label={t("detail.commits")}
                  value={formatNumber(project.commitCount)}
                />
                <Stat
                  icon={Package}
                  label={t("detail.releases")}
                  value={project.hasReleases ? String(project.releasesCount) : "—"}
                />
                <Stat
                  icon={Calendar}
                  label={t("detail.updated")}
                  value={<TimeAgo iso={project.pushedAt ?? project.updatedAt} />}
                />
              </Card>
            </Reveal>

            <Reveal delay={0.15}>
              <div className="flex items-center gap-4">
                <ViewCounter slug={project.slug} />
                <span className="text-xs text-muted-foreground">
                  {t("detail.created", { date: formatDate(project.createdAt) })}
                </span>
              </div>
            </Reveal>
          </div>
        </div>

        {aiSummary && (
          <Reveal className="mt-10">
            <Card className="relative overflow-hidden border-primary/30 bg-gradient-to-br from-primary/10 via-transparent to-transparent p-6">
              <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-primary">
                <BookOpen className="size-3.5" />
                {t("detail.summary")}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-foreground/90 sm:text-base">
                {aiSummary}
              </p>
            </Card>
          </Reveal>
        )}

        <div className="mt-10 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <Reveal className="min-w-0">
            <Card className="p-6 sm:p-8">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-lg font-semibold tracking-tight">{t("detail.readme")}</h2>
                <a
                  href={`${project.url}/blob/${project.defaultBranch}/README.md`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t("detail.viewOnGithub")}
                </a>
              </div>
              {readme ? (
                <MarkdownViewer content={readme} />
              ) : (
                <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                  {t("detail.noReadme")}
                </p>
              )}
            </Card>
          </Reveal>

          <div className="min-w-0 space-y-6">
            <Reveal delay={0.05}>
              <Card className="p-6">
                <h2 className="mb-4 text-sm font-semibold tracking-tight">{t("detail.commitActivity")}</h2>
                <CommitChart weeks={commitActivity} repo={project.name} />
              </Card>
            </Reveal>

            <Reveal delay={0.08}>
              <QualityCard report={quality} />
            </Reveal>

            <Reveal delay={0.1}>
              <Card className="p-6">
                <h2 className="mb-4 text-sm font-semibold tracking-tight">{t("detail.languages")}</h2>
                <LanguageBars languages={languageShares} />
              </Card>
            </Reveal>

            {latestRelease && (
              <Reveal delay={0.15}>
                <Card className="p-6">
                  <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-tight">
                    <Package className="size-4 text-primary" />
                    {t("detail.latestRelease")}
                  </h2>
                  <a
                    href={latestRelease.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group"
                  >
                    <p className="font-mono text-sm font-semibold group-hover:text-primary">
                      {latestRelease.name}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {latestRelease.publishedAt ? formatDate(latestRelease.publishedAt) : t("detail.recently")}
                    </p>
                    {latestRelease.body && (
                      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                        {stripMarkdown(latestRelease.body, 180)}
                      </p>
                    )}
                  </a>
                </Card>
              </Reveal>
            )}

            {contributors.length > 0 && (
              <Reveal delay={0.2}>
                <Card className="p-6">
                  <h2 className="mb-4 text-sm font-semibold tracking-tight">
                    {t("detail.topContributors")}
                  </h2>
                  <ul className="space-y-3">
                    {contributors.map((contributor) => (
                      <li key={contributor.login}>
                        <a
                          href={contributor.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-3 rounded-md p-1 transition-colors hover:bg-accent"
                        >
                          <Image
                            src={contributor.avatarUrl}
                            alt={contributor.login}
                            width={32}
                            height={32}
                            className="rounded-full"
                          />
                          <span className="min-w-0 flex-1 truncate text-sm font-medium">
                            {contributor.login}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {t("detail.commitCount", { count: contributor.contributions })}
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </Card>
              </Reveal>
            )}
          </div>
        </div>

        {related.length > 0 && (
          <section className="mt-16" aria-labelledby="related-heading">
            <Reveal>
              <h2
                id="related-heading"
                className="mb-8 flex items-center gap-2 text-lg font-semibold tracking-tight"
              >
                <Globe className="size-4 text-primary" aria-hidden />
                {t("detail.related")}
              </h2>
            </Reveal>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((p, i) => (
                <Reveal key={p.name} delay={i * 0.06} className="min-w-0">
                  <ProjectCard project={p} className="h-full" />
                </Reveal>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
