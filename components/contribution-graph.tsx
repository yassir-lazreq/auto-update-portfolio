"use client";

import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { ContributionWeek } from "@/lib/types";

const LEVEL_CLASSES = [
  "bg-primary/[0.08]",
  "bg-primary/25",
  "bg-primary/45",
  "bg-primary/70",
  "bg-primary",
] as const;

export function ContributionGraph({
  weeks,
  className,
}: {
  weeks: ContributionWeek[];
  className?: string;
}) {
  const { locale, t } = useI18n();
  if (weeks.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
        {t("contribution.requiresToken")}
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
          {t("contribution.total", { total: total.toLocaleString(locale) })}
        </p>
        <p className="text-xs text-muted-foreground">
          {t("contribution.range", { year })}
        </p>
      </div>
      <div className="overflow-x-auto pb-2">
        <div
          className="grid auto-rows-[11px] grid-flow-col gap-[3px]"
          style={{ gridTemplateRows: "repeat(7, 11px)" }}
          role="img"
          aria-label={t("contribution.aria", { total })}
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
                title={t("contribution.dayTooltip", { date: day.date, count: day.count })}
              />
            ))
          )}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
        <span>{t("contribution.less")}</span>
        {LEVEL_CLASSES.map((cls, i) => (
          <span key={i} className={cn("size-[11px] rounded-[2px]", cls)} aria-hidden />
        ))}
        <span>{t("contribution.more")}</span>
        <span className="ml-3" title={t("contribution.busiest", { count: maxDay })}>
          {t("contribution.bestDay", { count: maxDay })}
        </span>
      </div>
    </div>
  );
}
