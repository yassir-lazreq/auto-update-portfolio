import { cn } from "@/lib/utils";
import type { ContributionWeek } from "@/lib/types";

const LEVEL_CLASSES = [
  "bg-emerald-500/[0.08]",
  "bg-emerald-500/25",
  "bg-emerald-500/45",
  "bg-emerald-500/70",
  "bg-emerald-500",
] as const;

export function ContributionGraph({ weeks, className }: { weeks: ContributionWeek[]; className?: string }) {
  if (weeks.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
        Contribution data requires a GITHUB_TOKEN (GraphQL). Add it to see this chart.
      </p>
    );
  }

  const total = weeks.flat().reduce((sum, day) => sum + day.count, 0);
  const maxDay = Math.max(...weeks.flat().map((d) => d.count), 0);
  const year = weeks.flat()[0]?.date.slice(0, 4) ?? "";

  return (
    <div className={className}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium">
          {total.toLocaleString()} contributions in the last year
        </p>
        <p className="text-xs text-muted-foreground">{year} — today</p>
      </div>
      <div className="overflow-x-auto pb-2">
        <div
          className="grid auto-rows-[11px] grid-flow-col gap-[3px]"
          style={{ gridTemplateRows: "repeat(7, 11px)" }}
          role="img"
          aria-label={`Contribution graph: ${total} contributions in the last year`}
        >
          {weeks.map((week, weekIndex) =>
            week.map((day, dayIndex) => (
              <div
                key={`${weekIndex}-${dayIndex}`}
                className={cn(
                  "size-[11px] rounded-[2px]",
                  LEVEL_CLASSES[day.level],
                  day.level > 0 && "transition-transform hover:scale-125"
                )}
                title={`${day.date}: ${day.count} contribution${day.count === 1 ? "" : "s"}`}
              />
            ))
          )}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
        <span>Less</span>
        {LEVEL_CLASSES.map((cls, i) => (
          <span key={i} className={cn("size-[11px] rounded-[2px]", cls)} aria-hidden />
        ))}
        <span>More</span>
        <span className="ml-3" title={`Busiest day: ${maxDay}`}>
          best day: {maxDay}
        </span>
      </div>
    </div>
  );
}
