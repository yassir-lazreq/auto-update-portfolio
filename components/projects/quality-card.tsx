"use client";

import type { QualityGrade, QualityReport } from "@/lib/scoring";
import { useI18n } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const FACTOR_KEYS: Record<string, { label: DictKey; description: DictKey }> = {
  readme: { label: "quality.factor.readme", description: "quality.factor.readmeDesc" },
  website: { label: "quality.factor.website", description: "quality.factor.websiteDesc" },
  description: {
    label: "quality.factor.description",
    description: "quality.factor.descriptionDesc",
  },
  recentActivity: {
    label: "quality.factor.recentActivity",
    description: "quality.factor.recentActivityDesc",
  },
  stars: { label: "quality.factor.stars", description: "quality.factor.starsDesc" },
  topics: { label: "quality.factor.topics", description: "quality.factor.topicsDesc" },
  license: { label: "quality.factor.license", description: "quality.factor.licenseDesc" },
  forks: { label: "quality.factor.forks", description: "quality.factor.forksDesc" },
  commits: { label: "quality.factor.commits", description: "quality.factor.commitsDesc" },
  releases: { label: "quality.factor.releases", description: "quality.factor.releasesDesc" },
};

const GRADE_STYLES: Record<QualityGrade, string> = {
  A: "border-primary/40 bg-primary/10 text-primary",
  B: "border-highlight/40 bg-highlight/10 text-highlight",
  C: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  D: "border-orange-500/40 bg-orange-500/10 text-orange-600 dark:text-orange-400",
  F: "border-destructive/40 bg-destructive/10 text-destructive",
};

export function QualityCard({ report }: { report: QualityReport }) {
  const { locale, t } = useI18n();
  return (
    <Card className="p-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight">{t("quality.title")}</h2>
        <span
          className={cn(
            "inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-sm font-bold",
            GRADE_STYLES[report.grade]
          )}
          title={t("quality.scoreTitle", { percent: report.percent })}
        >
          {report.grade}
        </span>
      </div>

      <ul className="space-y-3">
        {report.factors.map((factor) => {
          const pct = factor.max > 0 ? Math.round((factor.points / factor.max) * 100) : 0;
          const labels = FACTOR_KEYS[factor.key];
          const label = labels ? t(labels.label) : factor.label;
          const description = labels ? t(labels.description) : factor.description;
          return (
            <li key={factor.key} title={description}>
              <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium">{label}</span>
                <span className="tabular-nums text-muted-foreground">
                  {factor.points}/{factor.max}
                </span>
              </div>
              <div
                className="h-1.5 overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={`${label}: ${pct}%`}
              >
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>

      {report.readmeSignals && (
        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-border pt-4">
          {report.readmeSignals.hasSections && (
            <Badge variant="soft">{t("quality.sectioned")}</Badge>
          )}
          {report.readmeSignals.hasBadges && <Badge variant="soft">{t("quality.badges")}</Badge>}
          {report.readmeSignals.mentionsCi && <Badge variant="soft">{t("quality.ci")}</Badge>}
          {report.readmeSignals.mentionsTests && (
            <Badge variant="soft">{t("quality.tests")}</Badge>
          )}
          <Badge variant="muted">
            {t("quality.chars", { count: report.readmeSignals.length.toLocaleString(locale) })}
          </Badge>
        </div>
      )}

      <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
        {t("quality.footer")}
      </p>
    </Card>
  );
}
