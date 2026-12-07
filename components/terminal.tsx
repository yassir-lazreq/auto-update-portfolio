"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useSite } from "@/components/site-provider";

type Line = { prompt?: boolean; text: string; accent?: boolean; typing?: boolean };

function terminalLines(username: string, title: string): Line[] {
  return [
    { prompt: true, text: "whoami", typing: true },
    { accent: true, text: `${username} — ${title}` },
    { prompt: true, text: "cat stack.json", typing: true },
    { accent: true, text: "{ Next.js, TypeScript, Tailwind, Node, PostgreSQL, AWS }" },
    { prompt: true, text: "npm run deploy", typing: true },
    { accent: true, text: "✓ deployed to production — live from GitHub", typing: true },
    { prompt: true, text: "git push", typing: true },
    { accent: true, text: "→ portfolio updated automatically ✦", typing: true },
  ];
}

export function Terminal({ className }: { className?: string }) {
  const site = useSite();
  const [visibleLines, setVisibleLines] = React.useState(0);
  const reduce = useReducedMotion();
  const lines = React.useMemo(() => terminalLines(site.githubUsername, site.title), [site.githubUsername, site.title]);
  const [prevReduce, setPrevReduce] = React.useState<boolean | null | undefined>(undefined);
  if (reduce !== prevReduce) {
    setPrevReduce(reduce);
    if (reduce) setVisibleLines(lines.length);
  }

  React.useEffect(() => {
    if (reduce) return;
    let mounted = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    lines.forEach((_, i) => {
      timers.push(
        setTimeout(() => {
          if (mounted) setVisibleLines(i + 1);
        }, 900 + i * 850)
      );
    });
    return () => {
      mounted = false;
      timers.forEach(clearTimeout);
    };
  }, [reduce, lines]);

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-[#0d0e11] text-left font-mono text-[13px] leading-relaxed shadow-2xl shadow-black/40",
        className
      )}
      role="img"
      aria-label={`Terminal introduction: ${site.githubUsername}, ${site.title}`}
    >
      <div className="flex items-center gap-1.5 border-b border-white/10 bg-white/[0.03] px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
        <span className="size-2.5 rounded-full bg-[#febc2e]" />
        <span className="size-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-3 text-[11px] text-[#8b8d93]">{site.githubUsername}@portfolio: ~</span>
      </div>
      <div className="min-h-[212px] px-4 py-3.5 text-[#c9c7c0]">
        {lines.slice(0, visibleLines).map((line, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            className="flex flex-wrap items-baseline gap-2"
          >
            {line.prompt && (
              <span className="select-none text-[#8b8d93]">
                <span className="text-[#8ba896]">➜</span>{" "}
                <span className="text-[#c8b6a6]">~</span>{" "}
              </span>
            )}
            <span className={cn(line.accent && "text-[#eae8e3]")}>{line.text}</span>
            {i === visibleLines - 1 && (
              <span className="ml-0.5 inline-block h-4 w-2 animate-blink bg-[#8ba896] align-middle" />
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}
