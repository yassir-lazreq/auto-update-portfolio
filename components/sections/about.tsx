import Image from "next/image";
import Link from "next/link";
import { Briefcase, Code2, GitBranch, Mail, MapPin, Rocket, Star } from "lucide-react";
import { getProfile, getPublicSite } from "@/lib/config";
import type { GitHubUser } from "@/lib/types";
import { formatNumber } from "@/lib/utils";
import { Reveal, Stagger, StaggerItem } from "@/components/motion";
import { SectionHeading } from "@/components/section-heading";
import { Card } from "@/components/ui/card";

export function About({ user }: { user: GitHubUser }) {
  const site = getPublicSite();
  const profile = getProfile();
  const avatarSrc = site.avatar;
  const facts = [
    { icon: MapPin, label: "Based in", value: site.location },
    { icon: Briefcase, label: "Current role", value: site.title },
    { icon: Mail, label: "Email", value: site.email, href: `mailto:${site.email}` },
    { icon: Rocket, label: "Focus", value: "Web apps · Developer tools" },
  ];
  const stats = [
    { label: "GitHub stars", value: formatNumber(user.totalStars), icon: Star },
    { label: "Followers", value: formatNumber(user.followers), icon: Code2 },
    { label: "Repositories", value: String(user.publicRepos), icon: GitBranch },
    { label: "Commits", value: formatNumber(user.totalCommits), icon: Code2 },
  ];

  return (
    <section id="about" className="relative scroll-mt-24 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="About"
          title="Engineer by day, builder by night"
          description="A short introduction to who I am and how I work."
        />

        <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
          <Reveal>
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
                    className="flex items-center gap-3 rounded-lg border border-border bg-background/50 p-3.5"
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

          <div className="flex flex-col gap-4">
            <Reveal delay={0.1}>
              <Card className="flex items-center gap-4 p-6">
                <div className="relative shrink-0">
                  <div className="absolute -inset-1 rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 opacity-70 blur-sm" />
                  <Image
                    src={avatarSrc}
                    alt={`${site.name} avatar`}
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
                    View GitHub profile →
                  </Link>
                </div>
              </Card>
            </Reveal>

            <Stagger className="grid flex-1 grid-cols-2 gap-4" delay={0.15}>
              {stats.map((stat) => (
                <StaggerItem key={stat.label}>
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
