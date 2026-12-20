"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDownWideNarrow, FolderSearch, Search, X } from "lucide-react";
import type { Project } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/types";
import { ProjectCard } from "@/components/projects/project-card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type SortKey = "newest" | "stars" | "updated" | "name";

const PAGE_SIZE = 12;

const SORT_OPTIONS: { key: SortKey; labelKey: DictKey }[] = [
  { key: "newest", labelKey: "projects.sortNewest" },
  { key: "stars", labelKey: "projects.sortStars" },
  { key: "updated", labelKey: "projects.sortUpdated" },
  { key: "name", labelKey: "projects.sortName" },
];

function sortProjects(projects: Project[], sort: SortKey): Project[] {
  const list = [...projects];
  switch (sort) {
    case "newest":
      return list.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    case "stars":
      return list.sort((a, b) => b.stars - a.stars || b.score - a.score);
    case "updated":
      return list.sort(
        (a, b) =>
          new Date(b.pushedAt ?? b.updatedAt).getTime() -
          new Date(a.pushedAt ?? a.updatedAt).getTime()
      );
    case "name":
      return list.sort((a, b) => a.name.localeCompare(b.name));
  }
}

export function ProjectsExplorer({ projects }: { projects: Project[] }) {
  const { t } = useI18n();
  const [query, setQuery] = React.useState("");
  const [language, setLanguage] = React.useState<string | null>(null);
  const [sort, setSort] = React.useState<SortKey>("newest");
  const [visibleCount, setVisibleCount] = React.useState(PAGE_SIZE);

  const languages = React.useMemo(() => {
    const set = new Set<string>();
    for (const p of projects) if (p.language) set.add(p.language);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = projects.filter((p) => {
      const text = [p.name, p.description ?? "", ...p.topics].join(" ").toLowerCase();
      return (!q || text.includes(q)) && (!language || p.language === language);
    });
    return sortProjects(matched, sort);
  }, [projects, query, language, sort]);

  const visible = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  const reset = () => {
    setQuery("");
    setLanguage(null);
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div>
      <div className="mb-8 flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder={t("projects.searchPlaceholder")}
              className="pl-9"
              aria-label={t("projects.searchAria")}
            />
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <ArrowDownWideNarrow className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div
              className="flex min-w-0 items-center overflow-x-auto rounded-md border border-border p-0.5"
              role="group"
              aria-label={t("projects.sortAria")}
            >
              {SORT_OPTIONS.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setSort(option.key)}
                  aria-pressed={sort === option.key}
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded px-2 py-1.5 text-xs font-medium transition-colors sm:px-3",
                    sort === option.key
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {t(option.labelKey)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("projects.filterAria")}>
          <button
            type="button"
            onClick={() => setLanguage(null)}
            aria-pressed={language === null}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
              language === null
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:text-foreground"
            )}
          >
            {t("projects.all")}
          </button>
          {languages.map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setLanguage(lang)}
              aria-pressed={language === lang}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                language === lang
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground"
              )}
            >
              {lang}
            </button>
          ))}
        </div>

        <p className="text-xs text-muted-foreground" aria-live="polite">
          {t(filtered.length === 1 ? "projects.countOne" : "projects.countMany", {
            count: filtered.length,
          })}
          {language ? t("projects.countLanguage", { language }) : ""}
          {query ? t("projects.countQuery", { query }) : ""}
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-20 text-center">
          <FolderSearch className="size-10 text-muted-foreground/50" />
          <div>
            <p className="font-medium">{t("projects.emptyTitle")}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("projects.emptyBody")}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={reset}>
            <X />
            {t("projects.clear")}
          </Button>
        </div>
      ) : (
        <>
          <motion.div layout className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {visible.map((project, i) => (
                <motion.div
                  key={project.name}
                  layout
                  className="min-w-0"
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.35, delay: Math.min(i % PAGE_SIZE, 8) * 0.02 }}
                >
                  <ProjectCard project={project} className="h-full" />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>

          {hasMore && (
            <div className="mt-10 text-center">
              <Button
                variant="outline"
                size="lg"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                {t("projects.loadMore", { count: filtered.length - visibleCount })}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
