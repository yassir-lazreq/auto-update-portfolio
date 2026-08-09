"use client";

import * as React from "react";
import { FileDown, Mail, Sparkles } from "lucide-react";
import { AssistantChat } from "@/components/assistant/assistant-chat";
import { JobAnalyzer } from "@/components/assistant/job-analyzer";
import type { AskMode, AssistantProject, AssistantSite } from "@/components/assistant/assistant-data";

/**
 * The full "Ask Yassir" experience (/ask): chat with an Explore/Recruiter
 * mode switch, plus the dedicated recruiter job-comparison section.
 */
export function AskPage({
  site,
  projects,
  initialMode,
}: {
  site: AssistantSite;
  projects: AssistantProject[];
  initialMode: AskMode;
}) {
  // `/ask?mode=recruiter` deep link is read client-side so the page can stay
  // static (no searchParams on the server). useSyncExternalStore reads the URL
  // only after hydration (getServerSnapshot === initialMode), so there is no
  // hydration mismatch; the UI switcher is a local override on top of it.
  const [override, setOverride] = React.useState<AskMode | null>(null);
  const urlMode = React.useSyncExternalStore(
    () => () => {},
    () => {
      const param = new URLSearchParams(window.location.search).get("mode");
      return param === "recruiter" || param === "explore" ? param : null;
    },
    () => null,
  );
  const mode = override ?? urlMode ?? initialMode;
  const setMode = (next: AskMode) => setOverride(next);

  return (
    <div className="relative py-20 sm:py-24">
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-72 w-[44rem] max-w-full -translate-x-1/2 rounded-full bg-primary/10 blur-[120px]"
        aria-hidden
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <header className="mb-8 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <Sparkles className="size-3.5" aria-hidden />
            AI assistant
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Ask Yassir</h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Ask about skills, projects, experience, GitHub activity or contact
            info — every answer is grounded in this portfolio&apos;s real data.
          </p>
          {site.resumeUrl && (
            <a
              href={site.resumeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-background/70 px-4 py-2 text-xs font-medium text-foreground/80 transition-colors hover:border-primary/50 hover:text-primary"
            >
              <FileDown className="size-3.5" aria-hidden />
              Download CV
            </a>
          )}
        </header>

        <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
          <section className="flex h-[max(26rem,60vh)] flex-col overflow-hidden rounded-xl border border-border bg-popover shadow-lg shadow-black/5">
            <AssistantChat
              site={site}
              projects={projects}
              mode={mode}
              onChangeMode={setMode}
              projectSlug={null}
            />
          </section>

          <aside className="space-y-4">
            {mode === "recruiter" && <JobAnalyzer site={site} />}

            <a
              href={`mailto:${site.email}`}
              className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 text-sm text-foreground/80 transition-colors hover:border-primary/40 hover:text-foreground"
            >
              <Mail className="size-4 shrink-0 text-primary" aria-hidden />
              Prefer email? Reach {site.name} directly.
            </a>

            <p className="rounded-xl border border-border bg-card p-4 text-xs leading-relaxed text-muted-foreground">
              <strong className="font-medium text-foreground/80">Note:</strong> the assistant
              only knows what is published in this portfolio. It has no access
              to private data, tokens, or configuration, and may occasionally
              be wrong — especially about things not shown here.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}