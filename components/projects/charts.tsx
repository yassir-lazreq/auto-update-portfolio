import { cn } from "@/lib/utils";

export function CommitChart({
  weeks,
  repo,
  className,
}: {
  weeks: number[];
  repo: string;
  className?: string;
}) {
  if (weeks.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
        Commit activity unavailable for {repo}.
      </p>
    );
  }
  const max = Math.max(...weeks, 1);
  const total = weeks.reduce((a, b) => a + b, 0);
  const last52 = weeks.slice(-52);

  return (
    <div className={className}>
      <div className="mb-3 flex items-baseline justify-between">
        <p className="text-sm font-medium">{total.toLocaleString()} commits</p>
        <p className="text-xs text-muted-foreground">last 52 weeks</p>
      </div>
      <div className="flex h-20 items-end gap-[3px]" role="img" aria-label={`Commit chart for ${repo}`}>
        {last52.map((count, i) => (
          <div
            key={i}
            className="group relative flex-1 rounded-sm bg-primary/15 transition-colors hover:bg-primary/40"
            style={{ height: `${Math.max((count / max) * 100, 4)}%` }}
            title={`Week ${i + 1}: ${count} commits`}
          >
            <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded border border-border bg-popover px-1.5 py-0.5 text-[10px] opacity-0 transition-opacity group-hover:opacity-100">
              {count} commits
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LanguageBars({
  languages,
  className,
}: {
  languages: { name: string; percent: number; color: string | null }[];
  className?: string;
}) {
  if (languages.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
        Language data unavailable.
      </p>
    );
  }
  const top = languages.slice(0, 6);
  return (
    <div className={className}>
      <div
        className="flex h-2.5 w-full overflow-hidden rounded-full"
        role="img"
        aria-label={`Language distribution: ${top.map((l) => `${l.name} ${l.percent}%`).join(", ")}`}
      >
        {top.map((lang) => (
          <div
            key={lang.name}
            className={cn("h-full", lang.percent <= 1 && "min-w-1")}
            style={{
              width: `${lang.percent}%`,
              background: lang.color ?? "var(--muted-foreground)",
            }}
            title={`${lang.name} ${lang.percent}%`}
          />
        ))}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5">
        {top.map((lang) => (
          <li key={lang.name} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className="size-2 rounded-full"
              style={{ background: lang.color ?? "var(--muted-foreground)" }}
              aria-hidden
            />
            <span className="font-medium text-foreground">{lang.name}</span>
            {lang.percent}%
          </li>
        ))}
      </ul>
    </div>
  );
}
