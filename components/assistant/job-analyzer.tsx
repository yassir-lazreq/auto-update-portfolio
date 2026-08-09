"use client";

import * as React from "react";
import { track } from "@vercel/analytics/react";
import { BriefcaseBusiness, Loader2, ScanSearch } from "lucide-react";
import { MarkdownViewer } from "@/components/projects/markdown-viewer";
import {
  safeAssistantMarkdown,
  type AssistantSite,
} from "@/components/assistant/assistant-data";
import { UNAVAILABLE_TEXT, useAssistant } from "@/components/assistant/use-assistant";

/**
 * Recruiter job-description matcher. The result is a structured Markdown
 * breakdown from the same endpoint; score is presented as an approximate
 * portfolio match, never an objective probability.
 */
export function JobAnalyzer({
  site,
}: {
  site: AssistantSite;
}) {
const [job, setJob] = React.useState("");
  const { messages, status, send, stop } = useAssistant({ mode: "recruiter" });
  const loading = status === "loading";
  const reply = messages.filter((m) => m.role === "assistant").at(-1);
  const replyContent = reply ? safeAssistantMarkdown(reply.content, site) : "";

  const analyze = () => {
    const text = job.trim();
    if (!text || loading) return;
    void track("recruiter_job_analyzed");
    void send("Analyze this job description against Yassir's portfolio.", text);
  };

  return (
    <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/10 via-transparent to-transparent p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
        <BriefcaseBusiness className="size-4 text-primary" aria-hidden />
        Compare a job with Yassir
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Paste a job description — the assistant checks it against the real
        portfolio data and reports matches and gaps.
      </p>

      <form
        className="mt-4"
        onSubmit={(event) => {
          event.preventDefault();
          analyze();
        }}
      >
        <label htmlFor="job-description" className="sr-only">
          Job description
        </label>
        <textarea
          id="job-description"
          rows={7}
          value={job}
          onChange={(event) => setJob(event.target.value)}
          placeholder="Paste job description here..."
          className="w-full resize-y rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60 focus:ring-1 focus:ring-primary/30"
        />
        <div className="mt-3 flex items-center gap-3">
          <button
            type="submit"
            disabled={!job.trim() || loading}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Analyzing…
              </>
            ) : (
              <>
                <ScanSearch className="size-4" aria-hidden />
                Analyze compatibility
              </>
            )}
          </button>
          {loading && (
            <button
              type="button"
              onClick={stop}
              className="text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              Stop
            </button>
          )}
        </div>
      </form>

      {status === "error" && !replyContent && (
        <p className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {UNAVAILABLE_TEXT}
        </p>
      )}
      {reply && replyContent && (
        <div className="mt-5 space-y-2">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Result</p>
          <div className="min-w-0 rounded-xl border border-border bg-popover px-4 py-3">
            <MarkdownViewer content={replyContent} className="text-sm" />
          </div>
        </div>
      )}

      <p className="mt-3 text-[10px] text-muted-foreground">
        The estimate is an approximate score of portfolio evidence only — not a
        hiring probability. Anything with no portfolio evidence is marked as
        not demonstrated.
      </p>
    </div>
  );
}