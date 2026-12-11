import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Generated cover used when a repository has no captured visual.
 *
 * It is deliberately typographic rather than decorative: the project name and
 * description are the only real information we have, so the cover shows them
 * instead of pretending to be a screenshot.
 */
function GeneratedCover({
  name,
  description,
  color,
  language,
  topics,
}: {
  name: string;
  description: string | null;
  color: string | null;
  language: string | null;
  topics: string[];
}) {
  const base = color ?? "#8ba896";
  const tint = topics[0] ?? language;

  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden p-5"
      style={{
        background: `radial-gradient(130% 120% at 12% -10%, ${base}33 0%, transparent 55%), radial-gradient(120% 120% at 105% 110%, #c8b6a626 0%, transparent 52%), linear-gradient(140deg, #0b0c0f 0%, #14161b 60%, #0e1013 100%)`,
      }}
    >
      <div
        className="absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage: `radial-gradient(circle at 1.5px 1.5px, ${base} 1.1px, transparent 0)`,
          backgroundSize: "20px 20px",
        }}
        aria-hidden
      />
      {/* Diagonal light sweep, anchored to the language colour. */}
      <div
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rotate-12 rounded-full opacity-25 blur-3xl"
        style={{ background: base }}
        aria-hidden
      />

      <div className="relative flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-white/70 backdrop-blur-sm">
          <span className="size-1.5 rounded-full" style={{ background: base }} aria-hidden />
          {language ?? "repository"}
        </span>
        {tint && (
          <span className="max-w-[45%] truncate rounded-full border border-white/10 bg-black/35 px-2.5 py-1 font-mono text-[10px] text-white/55 backdrop-blur-sm">
            {tint}
          </span>
        )}
      </div>

      <div className="relative mt-2">
        <h3 className="line-clamp-2 break-words text-[1.35rem] font-semibold leading-tight tracking-tight text-white/95">
          {name}
        </h3>
        {description && (
          <p className="mt-2 line-clamp-2 text-[11.5px] leading-relaxed text-white/50">
            {description}
          </p>
        )}
      </div>

      <div className="relative mt-4 flex items-center gap-2">
        <div
          className="h-[3px] w-20 rounded-full opacity-90"
          style={{ background: `linear-gradient(90deg, ${base}, transparent)` }}
          aria-hidden
        />
        <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/35">
          open source
        </span>
      </div>
    </div>
  );
}

export function ProjectCover({
  name,
  description = null,
  cover,
  languageColor,
  language = null,
  topics,
  className,
  priority = false,
}: {
  name: string;
  description?: string | null;
  cover?: string | null;
  languageColor: string | null;
  language?: string | null;
  topics: string[];
  className?: string;
  /** Preload the image — set on the project detail page, where the cover is the LCP. */
  priority?: boolean;
}) {
  return (
    <div className={cn("relative aspect-video w-full overflow-hidden", className)}>
      {cover ? (
        <Image
          src={cover}
          alt={`${name} preview`}
          fill
          priority={priority}
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
          unoptimized={cover.startsWith("data:")}
        />
      ) : (
        <GeneratedCover
          name={name}
          description={description}
          color={languageColor}
          language={language}
          topics={topics}
        />
      )}
    </div>
  );
}
