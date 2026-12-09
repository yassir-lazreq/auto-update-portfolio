"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ArrowRight,
  Copy,
  Home,
  Languages,
  Layers,
  Mail,
  Moon,
  Search,
  Star,
  Sun,
} from "lucide-react";
import { GithubIcon } from "@/components/icons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { useSite } from "@/components/site-provider";

export type PaletteProject = {
  name: string;
  slug: string;
  description: string | null;
  language: string | null;
  languageColor: string | null;
  stars: number;
};

type Item =
  | { kind: "project"; project: PaletteProject }
  | { kind: "link"; label: string; href: string; icon: React.ReactNode }
  | { kind: "action"; label: string; run: () => void; icon: React.ReactNode };

export function CommandPalette({ projects }: { projects: PaletteProject[] }) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);
  const router = useRouter();
  const pathname = usePathname();
  const { setTheme, resolvedTheme } = useTheme();
  const { locale, t } = useI18n();
  const { githubUsername, email } = useSite();
  const inputRef = React.useRef<HTMLInputElement>(null);

  const openPalette = React.useCallback(() => {
    setQuery("");
    setActive(0);
    setOpen(true);
    setTimeout(() => inputRef.current?.focus(), 60);
  }, []);

  React.useEffect(() => {
    const handler = () => openPalette();
    document.addEventListener("open-palette", handler);
    return () => document.removeEventListener("open-palette", handler);
  }, [openPalette]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openPalette();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openPalette]);

  const q = query.trim().toLowerCase();
  const items: Item[] = React.useMemo(() => {
    const projectsList: Item[] = projects
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          (p.description ?? "").toLowerCase().includes(q) ||
          (p.language ?? "").toLowerCase().includes(q)
      )
      .slice(0, 8)
      .map((p) => ({ kind: "project", project: p }));

    const links: Item[] = [
      {
        kind: "link",
        label: t("nav.home"),
        href: "/",
        icon: <Home className="size-4" />,
      },
      {
        kind: "link",
        label: t("palette.allProjects"),
        href: "/projects",
        icon: <Layers className="size-4" />,
      },
      {
        kind: "link",
        label: t("palette.stats"),
        href: "/stats",
        icon: <Star className="size-4" />,
      },
      {
        kind: "link",
        label: t("palette.openGithub", { username: githubUsername }),
        href: `https://github.com/${githubUsername}`,
        icon: <GithubIcon className="size-4" />,
      },
      {
        kind: "action",
        label: t("palette.copyEmail"),
        run: () => navigator.clipboard.writeText(email),
        icon: <Mail className="size-4" />,
      },
      {
        kind: "action",
        label: resolvedTheme === "dark" ? t("palette.themeLight") : t("palette.themeDark"),
        run: () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
        icon: resolvedTheme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />,
      },
      {
        kind: "action",
        label:
          locale === "fr" ? t("palette.switchToEnglish") : t("palette.switchToFrench"),
        run: () =>
          router.push(
            `/${locale === "fr" ? "en" : "fr"}${pathname === "/" ? "" : pathname}${window.location.hash}`
          ),
        icon: <Languages className="size-4" />,
      },
    ];

    return [...projectsList, ...links];
  }, [q, projects, resolvedTheme, setTheme, email, githubUsername, t, locale, pathname, router]);

  const safeActive = Math.min(active, Math.max(items.length - 1, 0));

  const runItem = (item: Item) => {
    setOpen(false);
    if (item.kind === "project") {
      router.push(`/projects/${item.project.slug}`);
    } else if (item.kind === "link") {
      if (item.href.startsWith("http")) window.open(item.href, "_blank");
      else router.push(item.href);
    } else {
      item.run();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? openPalette() : setOpen(false))}>
      <DialogContent className="top-[18%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 sm:rounded-2xl">
        <DialogHeader className="sr-only">
          <DialogTitle>{t("palette.title")}</DialogTitle>
          <DialogDescription>{t("palette.description")}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2.5 border-b border-border px-4">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, items.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter" && items[safeActive]) {
                runItem(items[safeActive]);
              }
            }}
            placeholder={t("palette.searchPlaceholder")}
            className="h-12 border-0 bg-transparent shadow-none focus-visible:outline-none focus-visible:ring-0"
            aria-label={t("palette.searchAria")}
          />
          <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:block">
            ESC
          </kbd>
        </div>
        <div className="max-h-[380px] overflow-y-auto p-2">
          {items.length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              {t("palette.noResults", { query })}
            </p>
          )}
          <ul role="listbox" aria-label={t("palette.results")}>
            {items.map((item, i) => (
              <li key={`${item.kind}-${item.kind === "project" ? item.project.name : item.kind === "link" ? item.href : item.label}`}>
                <button
                  role="option"
                  aria-selected={i === safeActive}
                  onClick={() => runItem(item)}
                  onMouseEnter={() => setActive(i)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
                    i === safeActive ? "bg-accent text-accent-foreground" : "text-foreground"
                  )}
                >
                  {item.kind === "project" ? (
                    <>
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{
                          background: item.project.languageColor ?? "var(--muted-foreground)",
                        }}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{item.project.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.project.description ?? t("palette.noDescription")}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                        <Star className="size-3" />
                        {item.project.stars}
                      </span>
                    </>
                  ) : (
                    <>
                      {item.icon}
                      <span className="flex-1">{item.label}</span>
                    </>
                  )}
                  {i === safeActive && <ArrowRight className="size-3.5 shrink-0 opacity-60" />}
                </button>
              </li>
            ))}
          </ul>
          {items.length > 0 && (
            <div className="flex items-center gap-3 border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-border bg-muted px-1 font-mono">↑↓</kbd>{" "}
                {t("palette.navigate")}
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-border bg-muted px-1 font-mono">↵</kbd>{" "}
                {t("palette.open")}
              </span>
              {!q && (
                <span className="ml-auto inline-flex items-center gap-1">
                  <Copy className="size-3" /> {t("palette.synced", { count: projects.length })}
                </span>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
