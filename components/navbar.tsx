"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { motion, useScroll, useSpring, AnimatePresence } from "framer-motion";
import { Menu, Search, X } from "lucide-react";
import { useSite } from "@/components/site-provider";
import { useI18n } from "@/lib/i18n";
import { stripLocale } from "@/lib/i18n/config";
import { navLabelKey } from "@/lib/i18n/dictionary";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Navbar() {
  const { name, monogram, avatar, nav } = useSite();
  const { t } = useI18n();
  const pathname = stripLocale(usePathname());
  const [open, setOpen] = React.useState(false);
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.3 });

  const [scrolled, setScrolled] = React.useState(false);
  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        document.dispatchEvent(new CustomEvent("open-palette"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header className="fixed inset-x-0 top-0 z-40">
      <motion.div
        style={{ scaleX: progress }}
        className="h-[2px] origin-left bg-gradient-to-r from-primary via-highlight to-primary"
        aria-hidden
      />
      <nav
        aria-label={t("nav.main")}
        className={cn(
          "mx-auto flex h-16 max-w-6xl items-center justify-between px-4 transition-all duration-300 sm:px-6",
          scrolled ? "glass mt-2 max-w-5xl rounded-full border border-border/60 shadow-lg shadow-black/5" : "max-w-6xl"
        )}
      >
        <Link href="/" className="group flex shrink-0 items-center gap-2.5" aria-label={t("nav.homeAria")}>
          {avatar ? (
            <Image
              src={avatar}
              alt={name}
              width={32}
              height={32}
              className="size-8 rounded-full border border-border/60 object-cover shadow-md shadow-primary/20 transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-highlight font-mono text-xs font-bold text-primary-foreground shadow-md shadow-primary/25 transition-transform duration-300 group-hover:rotate-6 group-hover:scale-105">
              {monogram}
            </span>
          )}
          <span className="hidden whitespace-nowrap font-semibold tracking-tight sm:block">{name}</span>
        </Link>

        <div className="hidden items-center gap-1 md:flex">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                isActive(item.href)
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {navLabelKey(item.href) ? t(navLabelKey(item.href)!) : item.label}
            </Link>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            className="hidden gap-2 rounded-full text-muted-foreground lg:flex"
            onClick={() => document.dispatchEvent(new CustomEvent("open-palette"))}
          >
            <Search className="size-3.5" />
            <span className="text-xs">{t("nav.searchProjects")}</span>
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">
              ⌘K
            </kbd>
          </Button>
          <LanguageSwitcher />
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={open ? t("nav.closeMenu") : t("nav.openMenu")}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </Button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="mx-4 mt-2 overflow-hidden rounded-2xl border border-border bg-popover/95 p-2 shadow-xl backdrop-blur-xl md:hidden"
          >
            {[...nav, { label: t("nav.home"), href: "/" }]
              .sort((a) => (a.href === "/" ? -1 : 0))
              .map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "block rounded-lg px-4 py-2.5 text-sm font-medium transition-colors",
                    isActive(item.href)
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                >
                  {navLabelKey(item.href) ? t(navLabelKey(item.href)!) : item.label}
                </Link>
              ))}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
