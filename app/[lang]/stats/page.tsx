import type { Metadata } from "next";
import Image from "next/image";
import {
  Building2,
  CalendarDays,
  Code2,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  Globe,
  Heart,
  MapPin,
  Star,
  Users,
} from "lucide-react";
import { getProfile } from "@/lib/config";
import { getTranslator } from "@/lib/i18n/server";
import {
  getContributions,
  getLanguageShares,
  getRecentActivity,
  getUser,
} from "@/lib/sync";
import { getCachedVisibleProjects } from "@/lib/projects";
import { formatDate, formatNumber } from "@/lib/utils";
import { ContributionGraph } from "@/components/contribution-graph";
import { LanguageBars } from "@/components/projects/charts";
import { Reveal } from "@/components/motion";
import { TimeAgo } from "@/components/time-ago";
import { Card } from "@/components/ui/card";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getTranslator();
  return {
    title: t("stats.metaTitle"),
    description: t("stats.metaDescription", { name: getProfile(locale).name }),
    alternates: {
      canonical: "/stats",
    },
    openGraph: {
      type: "website",
      url: "/stats",
    },
  };
}

const ACTIVITY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  PushEvent: GitCommitHorizontal,
  CreateEvent: FolderGit2,
  ReleaseEvent: Globe,
  IssuesEvent: Star,
  PullRequestEvent: Code2,
  ForkEvent: GitBranch,
  WatchEvent: Heart,
};

export default async function StatsPage() {
  const { locale, t } = await getTranslator();
  const [user, contributions, activity, visibleProjects] = await Promise.all([
    getUser(),
    getContributions(),
    getRecentActivity(),
    getCachedVisibleProjects(),
  ]);
  const languages = await getLanguageShares(visibleProjects.map((p) => p.name));

  const totals = [
    { icon: Star, label: t("stats.starsEarned"), value: formatNumber(user.totalStars) },
    { icon: GitBranch, label: t("stats.forks"), value: formatNumber(user.totalForks) },
    { icon: FolderGit2, label: t("stats.publicRepos"), value: String(user.publicRepos) },
    { icon: Users, label: t("stats.followers"), value: formatNumber(user.followers) },
    { icon: GitCommitHorizontal, label: t("stats.commits"), value: formatNumber(user.totalCommits) },
  ];

  return (
    <div className="relative py-24 sm:py-28">
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-72 w-[44rem] max-w-full -translate-x-1/2 rounded-full bg-primary/10 blur-[150px]"
        aria-hidden
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="mb-10">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{t("stats.title")}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            {t("stats.description")}
          </p>
        </Reveal>

        <Reveal>
          <Card className="mb-8 flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
            <Image
              src={user.avatarUrl}
              alt={t("stats.avatarAlt", { name: user.name ?? user.login })}
              width={96}
              height={96}
              className="size-24 shrink-0 rounded-2xl border border-border object-cover"
            />
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold tracking-tight">{user.name}</h2>
              <p className="text-sm text-muted-foreground">
                @{user.login} · {user.bio ?? getProfile(locale).title}
              </p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
                {user.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-3.5" />
                    {user.location}
                  </span>
                )}
                {user.company && (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="size-3.5" />
                    {user.company}
                  </span>
                )}
                {user.blog && (
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="size-3.5" />
                    <a
                      href={user.blog.startsWith("http") ? user.blog : `https://${user.blog}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline"
                    >
                      {user.blog}
                    </a>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-3.5" />
                  {t("stats.joined", { date: formatDate(user.createdAt) })}
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 rounded-lg border border-border bg-background/50 px-4 py-3">
              <Users className="size-4 text-primary" />
              <div>
                <p className="font-mono text-lg font-semibold tabular-nums leading-none">
                  {formatNumber(user.followers)}
                </p>
                <p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                  {t("stats.following", { count: formatNumber(user.following) })}
                </p>
              </div>
            </div>
          </Card>
        </Reveal>

        <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {totals.map((stat, i) => (
            <Reveal key={stat.label} delay={i * 0.05} className="min-w-0">
              <Card className="group h-full p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-primary/10">
                <stat.icon className="size-4 text-primary transition-transform duration-300 group-hover:scale-110" />
                <p className="mt-3 font-mono text-2xl font-semibold tabular-nums">{stat.value}</p>
                <p className="mt-1 text-xs text-muted-foreground">{stat.label}</p>
              </Card>
            </Reveal>
          ))}
        </div>

        <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
          <Reveal className="min-w-0">
            <Card className="p-6 sm:p-8">
              <h2 className="mb-6 text-lg font-semibold tracking-tight">{t("stats.contributions")}</h2>
              <ContributionGraph weeks={contributions} />
            </Card>
          </Reveal>

          <Reveal delay={0.1} className="min-w-0">
            <Card className="h-full p-6 sm:p-8">
              <h2 className="mb-6 text-lg font-semibold tracking-tight">{t("stats.languages")}</h2>
              <LanguageBars languages={languages} />
            </Card>
          </Reveal>
        </div>

        {activity.length > 0 && (
          <Reveal className="mt-8">
            <Card className="p-6 sm:p-8">
              <h2 className="mb-6 text-lg font-semibold tracking-tight">{t("stats.recentActivity")}</h2>
              <ul className="space-y-1">
                {activity.map((event) => {
                  const Icon = ACTIVITY_ICONS[event.type] ?? Code2;
                  return (
                    <li key={event.id}>
                      <a
                        href={event.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-accent"
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-background/60">
                          <Icon className="size-3.5 text-primary" />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm">
                          <span className="font-medium">{event.description}</span>{" "}
                          <span className="font-mono text-xs text-primary">{event.repo}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          <TimeAgo iso={event.createdAt} />
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </Reveal>
        )}
      </div>
    </div>
  );
}
