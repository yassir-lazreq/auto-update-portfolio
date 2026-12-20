"use client";

import Link from "next/link";
import { ArrowUp, Mail, RefreshCcw } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useSite } from "@/components/site-provider";
import { useI18n } from "@/lib/i18n";
import { navLabelKey } from "@/lib/i18n/dictionary";
import { GithubIcon, LinkedinIcon, XIcon } from "@/components/icons";

type SocialLink = { label: string; href: string; icon: LucideIcon };

export function Footer() {
  const { name, email, githubUsername, linkedin, twitter, nav } = useSite();
  const { t } = useI18n();
  const socials: SocialLink[] = [
    { label: "GitHub", href: `https://github.com/${githubUsername}`, icon: GithubIcon },
    { label: "LinkedIn", href: linkedin ?? "", icon: LinkedinIcon },
    { label: t("contact.email"), href: `mailto:${email}`, icon: Mail },
    { label: "Twitter / X", href: twitter ?? "", icon: XIcon },
  ].filter((social): social is SocialLink => social.href.length > 0);

  return (
    <footer className="relative border-t border-border py-12">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-8 px-4 sm:px-6">
        <nav aria-label={t("nav.footer")} className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="py-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {navLabelKey(item.href) ? t(navLabelKey(item.href)!) : item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          {socials.map((social) => (
            <a
              key={social.label}
              href={social.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={social.label}
              className="flex size-9 items-center justify-center rounded-full border border-border text-muted-foreground transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:text-primary hover:shadow-md hover:shadow-primary/10"
            >
              <social.icon className="size-4" />
            </a>
          ))}
        </div>

        <div className="flex w-full flex-col items-center gap-4 border-t border-border pt-6 sm:flex-row sm:justify-between">
          <p className="text-center text-xs text-muted-foreground">
            © {new Date().getFullYear()} {name}. {t("footer.rights")}
          </p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <RefreshCcw className="size-3" />
            {t("footer.synced")}{" "}
            <a
              href={`https://github.com/${githubUsername}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-foreground hover:text-primary"
            >
              GitHub
            </a>
          </p>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            aria-label={t("footer.backToTop")}
          >
            {t("footer.backToTop")}
            <ArrowUp className="size-3.5" />
          </button>
        </div>
      </div>
    </footer>
  );
}
