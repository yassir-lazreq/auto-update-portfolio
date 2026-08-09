import Link from "next/link";
import Image from "next/image";
import { ArrowDown, FileText, Mail } from "lucide-react";
import { getPublicSite } from "@/lib/config";
import { GithubIcon, LinkedinIcon } from "@/components/icons";
import type { GitHubUser } from "@/lib/types";
import { formatNumber } from "@/lib/utils";
import { Reveal } from "@/components/motion";
import { Terminal } from "@/components/terminal";
import { Particles } from "@/components/particles";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function Hero({ user }: { user: GitHubUser }) {
  const site = getPublicSite();
  const avatarSrc = site.avatar;
  const linkedinHref = site.linkedin ?? `https://www.linkedin.com/in/${site.githubUsername}`;
  return (
    <section className="relative flex min-h-[100svh] items-center overflow-hidden pt-16" id="home">
      {/* Animated background */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_35%,black,transparent)]" />
        <div className="absolute -top-32 left-1/4 size-[28rem] animate-blob rounded-full bg-indigo-500/25 blur-[120px]" />
        <div className="absolute right-0 top-1/4 size-[24rem] animate-blob-slow rounded-full bg-fuchsia-500/20 blur-[120px]" />
        <div className="absolute bottom-0 left-1/2 size-[26rem] animate-blob rounded-full bg-cyan-400/15 blur-[120px] [animation-delay:4s]" />
        <Particles className="absolute inset-0 size-full" />
        <div className="bg-noise absolute inset-0" />
      </div>

      <div className="relative mx-auto grid w-full max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-10">
        <div>
          <Reveal>
            <Badge variant="soft" className="mb-6 gap-2 px-3 py-1">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
              </span>
              {site.availability}
            </Badge>
          </Reveal>

          <Reveal delay={0.08}>
            <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              {site.name.split(" ")[0]}{" "}
              <span className="gradient-text">{site.name.split(" ").slice(1).join(" ")}</span>
            </h1>
          </Reveal>

          <Reveal delay={0.16}>
            <p className="mt-3 text-lg font-medium text-muted-foreground sm:text-xl">
              {site.title}
            </p>
          </Reveal>

          <Reveal delay={0.24}>
            <p className="mt-5 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {site.shortBio}
            </p>
          </Reveal>

          <Reveal delay={0.32}>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {site.resumeUrl && (
                <Button asChild variant="gradient" size="lg">
                  <Link href={site.resumeUrl} target="_blank" rel="noopener noreferrer">
                    <FileText />
                    Download résumé
                  </Link>
                </Button>
              )}
              <Button asChild size="lg" variant="outline">
                <Link href={`https://github.com/${site.githubUsername}`} target="_blank" rel="noopener noreferrer">
                  <GithubIcon />
                  GitHub
                </Link>
              </Button>
              <Button asChild size="icon" variant="outline" aria-label="LinkedIn">
                <Link href={linkedinHref} target="_blank" rel="noopener noreferrer">
                  <LinkedinIcon />
                </Link>
              </Button>
              {site.email && (
                <Button asChild size="icon" variant="outline" aria-label="Email">
                  <Link href={`mailto:${site.email}`}>
                    <Mail />
                  </Link>
                </Button>
              )}
            </div>
          </Reveal>

          <Reveal delay={0.4}>
            <dl className="mt-12 flex max-w-md items-center justify-between gap-4 border-t border-border pt-6">
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted-foreground">Commits</dt>
                <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {formatNumber(user.totalCommits)}
                </dd>
              </div>
              <div className="h-10 w-px bg-border" />
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted-foreground">Repos</dt>
                <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {user.publicRepos}
                </dd>
              </div>
              <div className="h-10 w-px bg-border" />
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted-foreground">Followers</dt>
                <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {formatNumber(user.followers)}
                </dd>
              </div>
            </dl>
          </Reveal>
        </div>

        <Reveal delay={0.3} className="relative">
          <div className="absolute -inset-4 -z-10 rounded-3xl bg-gradient-to-br from-indigo-500/20 via-violet-500/10 to-transparent blur-2xl" />
          <div className="relative mx-auto mb-8 w-fit lg:mx-0">
            <div className="absolute -inset-8 -z-10 rounded-full bg-gradient-to-br from-indigo-500/30 via-violet-500/20 to-fuchsia-500/20 blur-3xl" />
            <div className="rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 p-1.5 shadow-2xl shadow-violet-500/25">
              <Image
                src={avatarSrc}
                alt={`${site.name} profile picture`}
                width={160}
                height={160}
                priority
                className="size-40 rounded-full border-4 border-background object-cover sm:size-48"
              />
            </div>
            <span className="absolute bottom-3 right-3 flex size-6 items-center justify-center rounded-full border-2 border-background bg-emerald-500">
              <span className="absolute size-3 animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative size-3 rounded-full bg-emerald-400" />
            </span>
          </div>
          <Terminal />
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 lg:justify-start">
            {["Next.js", "TypeScript", "Node.js", "AWS", "PostgreSQL"].map((tech) => (
              <span
                key={tech}
                className="rounded-full border border-border bg-card/60 px-3 py-1 font-mono text-xs text-muted-foreground backdrop-blur-sm"
              >
                {tech}
              </span>
            ))}
          </div>
        </Reveal>
      </div>

      <a
        href="#about"
        aria-label="Scroll to about section"
        className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 animate-float text-muted-foreground transition-colors hover:text-foreground sm:block"
      >
        <ArrowDown className="size-5" />
      </a>
    </section>
  );
}
