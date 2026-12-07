import type { QualityGrade, QualityReport } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const GRADE_STYLES: Record<QualityGrade, string> = {
  A: "border-primary/40 bg-primary/10 text-primary",
  B: "border-highlight/40 bg-highlight/10 text-highlight",
  C: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  D: "border-orange-500/40 bg-orange-500/10 text-orange-600 dark:text-orange-400",
  F: "border-destructive/40 bg-destructive/10 text-destructive",
};

export function QualityCard({ report }: { report: QualityReport }) {
  return (
    <Card className="p-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight">Quality report</h2>
        <span
          className={cn(
            "inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-sm font-bold",
            GRADE_STYLES[report.grade]
          )}
          title={`${report.percent}% of the maximum possible score`}
        >
          {report.grade}
        </span>
      </div>

      <ul className="space-y-3">
        {report.factors.map((factor) => {
          const pct = factor.max > 0 ? Math.round((factor.points / factor.max) * 100) : 0;
          return (
            <li key={factor.key} title={factor.description}>
              <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium">{factor.label}</span>
                <span className="tabular-nums text-muted-foreground">
                  {factor.points}/{factor.max}
                </span>
              </div>
              <div
                className="h-1.5 overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={`${factor.label}: ${pct}%`}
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
          {report.readmeSignals.hasSections && <Badge variant="soft">Sectioned README</Badge>}
          {report.readmeSignals.hasBadges && <Badge variant="soft">Badges</Badge>}
          {report.readmeSignals.mentionsCi && <Badge variant="soft">CI mentioned</Badge>}
          {report.readmeSignals.mentionsTests && <Badge variant="soft">Tests mentioned</Badge>}
          <Badge variant="muted">
            {report.readmeSignals.length.toLocaleString()} chars of docs
          </Badge>
        </div>
      )}

      <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
        Automatic grade from documentation, activity, engagement and maintenance
        signals. Weights are configurable in config/scoring.ts.
      </p>
    </Card>
  );
}
