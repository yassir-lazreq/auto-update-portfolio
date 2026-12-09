import { cn } from "@/lib/utils";
import { Reveal } from "@/components/motion";

export function Timeline({
  items,
  currentLabel = "Current",
}: {
  items: {
    title: string;
    subtitle: string;
    period: string;
    location?: string;
    description: string;
    tags?: string[];
    current?: boolean;
    href?: string;
  }[];
  currentLabel?: string;
}) {
  return (
    <ol className="relative border-s border-border ps-8">
      {items.map((item, i) => (
        <li key={i} className="relative pb-12 last:pb-0">
          <span
            className={cn(
              "absolute -start-[37px] top-1 size-3 rounded-full border-2 border-background",
              item.current
                ? "bg-primary shadow-[0_0_0_4px] shadow-primary/25"
                : "bg-muted-foreground/50"
            )}
            aria-hidden
          />
          <Reveal delay={i * 0.05}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className="text-base font-semibold sm:text-lg">{item.title}</h3>
              {item.current && (
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                  {currentLabel}
                </span>
              )}
              {item.href && (
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-primary hover:underline"
                >
                  {item.subtitle} ↗
                </a>
              )}
              {!item.href && <span className="text-sm font-medium">{item.subtitle}</span>}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
              <span>{item.period}</span>
              {item.location && (
                <>
                  <span aria-hidden>·</span>
                  <span>{item.location}</span>
                </>
              )}
            </div>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {item.description}
            </p>
            {item.tags && item.tags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {item.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-border bg-background/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </Reveal>
        </li>
      ))}
    </ol>
  );
}
