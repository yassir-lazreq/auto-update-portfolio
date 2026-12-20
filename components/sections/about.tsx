import Image from "next/image";
import Link from "next/link";
import { Briefcase, Code2, GitBranch, Mail, MapPin, Rocket, Star } from "lucide-react";
import { getProfile, getPublicSite } from "@/lib/config";
import { getTranslator } from "@/lib/i18n/server";
import type { GitHubUser } from "@/lib/types";
import { formatNumber } from "@/lib/utils";
import { Reveal, Stagger, StaggerItem } from "@/components/motion";
import { SectionHeading } from "@/components/section-heading";
import { Card } from "@/components/ui/card";

export async function About({ user }: { user: GitHubUser }) {
  const { locale, t } = await getTranslator();
  const site = getPublicSite(locale);
  const profile = getProfile(locale);
  const avatarSrc = site.avatar;
  const facts = [
    { icon: MapPin, label: t("about.basedIn"), value: site.location },
    { icon: Briefcase, label: t("about.currentRole"), value: site.title },
    { icon: Mail, label: t("about.email"), value: site.email, href: `mailto:${site.email}` },
    { icon: Rocket, label: t("about.focus"), value: t("about.focusValue") },
  ];
  const stats = [
    { label: t("about.stars"), value: formatNumber(user.totalStars), icon: Star },
    { label: t("about.followers"), value: formatNumber(user.followers), icon: Code2 },
    { label: t("about.repos"), value: String(user.publicRepos), icon: GitBranch },
    { label: t("about.commits"), value: formatNumber(user.totalCommits), icon: Code2 },
  ];

  return (
    <section id="about" className="relative scroll-mt-24 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow={t("about.eyebrow")}
          title={t("about.title")}
          description={t("about.description")}
        />

        <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
          <Reveal className="min-w-0">
            <Card className="h-full p-6 sm:p-8">
              <div className="space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {profile.bio.map((paragraph, i) => (
                  <p key={i} className="first:mt-0">
                    {paragraph}
                  </p>
                ))}
              </div>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {facts.map((fact) => (
                  <div
                    key={fact.label}
                    className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-background/50 p-3.5"
                  >
                    <fact.icon className="size-4 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        {fact.label}
                      </p>
                      {fact.href ? (
                        <a
                          href={fact.href}
                          className="block truncate text-sm font-medium hover:text-primary"
                        >
                          {fact.value}
                        </a>
                      ) : (
                        <p className="truncate text-sm font-medium">{fact.value}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </Reveal>

          <div className="flex min-w-0 flex-col gap-4">
            <Reveal delay={0.1}>
              <Card className="flex items-center gap-4 p-6">
                <div className="relative shrink-0">
                  <div className="absolute -inset-1 rounded-full bg-gradient-to-br from-primary via-primary to-highlight opacity-80 blur-[2px]" />
                  <Image
                    src={avatarSrc}
                    alt={t("about.avatarAlt", { name: site.name })}
                    width={72}
                    height={72}
                    className="relative size-[72px] rounded-full border-2 border-background object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-lg font-semibold">{user.name}</p>
                  <p className="truncate text-sm text-muted-foreground">@{user.login}</p>
                  <Link
                    href={user.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-block text-xs font-medium text-primary hover:underline"
                  >
                    {t("about.githubProfile")} →
                  </Link>
                </div>
              </Card>
            </Reveal>

            <Stagger className="grid flex-1 grid-cols-2 gap-4" delay={0.15}>
              {stats.map((stat) => (
                <StaggerItem key={stat.label} className="min-w-0">
                  <Card className="group h-full p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-primary/10">
                    <stat.icon className="size-4 text-primary transition-transform duration-300 group-hover:scale-110" />
                    <p className="mt-3 font-mono text-2xl font-semibold tabular-nums">
                      {stat.value}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">{stat.label}</p>
                  </Card>
                </StaggerItem>
              ))}
            </Stagger>
          </div>
        </div>
      </div>
    </section>
  );
}
