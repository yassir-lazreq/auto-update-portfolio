import Image from "next/image";
import { cn } from "@/lib/utils";

/** Generated gradient cover when a repository has no screenshot. */
function GeneratedCover({
  name,
  color,
  topics,
}: {
  name: string;
  color: string | null;
  topics: string[];
}) {
  const base = color ?? "#8ba896";
  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden p-5"
      style={{
        background: `radial-gradient(120% 120% at 15% 0%, ${base}26 0%, transparent 55%), radial-gradient(120% 120% at 100% 100%, #c8b6a61f 0%, transparent 50%), linear-gradient(135deg, #0d0e11 0%, #16181d 100%)`,
      }}
    >
      <div
        className="absolute inset-0 opacity-[0.13]"
        style={{
          backgroundImage: `radial-gradient(circle at 2px 2px, ${base} 1.2px, transparent 0)`,
          backgroundSize: "22px 22px",
        }}
        aria-hidden
      />
      <div className="relative flex items-start justify-between gap-3">
        <span
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] text-white/90 backdrop-blur-sm"
        >
          <span
            className="size-2 rounded-full"
            style={{ background: color ?? "transparent" }}
            aria-hidden
          />
          {name}
        </span>
        {topics.length > 0 && (
          <span className="rounded-full border border-white/10 bg-black/30 px-2.5 py-1 font-mono text-[10px] text-white/70 backdrop-blur-sm">
            {topics[0]}
          </span>
        )}
      </div>
      <div className="relative">
        <div
          className="h-1 w-24 rounded-full opacity-80"
          style={{ background: `linear-gradient(90deg, ${base}, transparent)` }}
          aria-hidden
        />
      </div>
    </div>
  );
}

export function ProjectCover({
  name,
  cover,
  languageColor,
  topics,
  className,
  priority = false,
}: {
  name: string;
  cover?: string | null;
  languageColor: string | null;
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
        <GeneratedCover name={name} color={languageColor} topics={topics} />
      )}
    </div>
  );
}
