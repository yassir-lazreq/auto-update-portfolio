"use client";

import * as React from "react";
import { track } from "@vercel/analytics/react";
import { ArrowUp, Loader2, OctagonX, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { MarkdownViewer } from "@/components/projects/markdown-viewer";
import {
  getModeLabels,
  getSuggestions,
  buildAssistantActions,
  safeAssistantMarkdown,
  type AskMode,
  type AssistantProject,
  type AssistantSite,
} from "@/components/assistant/assistant-data";
import { useAssistant } from "@/components/assistant/use-assistant";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type AssistantChatProps = {
  site: AssistantSite;
  projects: AssistantProject[];
  mode: AskMode;
  onChangeMode: (mode: AskMode) => void;
  projectSlug?: string | null;
  compact?: boolean;
  onOpenJobPage?: () => void;
  autoFocus?: boolean;
};

export function AssistantChat({
  site,
  projects,
  mode,
  onChangeMode,
  projectSlug,
  compact = false,
  onOpenJobPage,
  autoFocus,
}: AssistantChatProps) {
  const { locale, t } = useI18n();
  const { messages, status, send, stop, retry, clear } = useAssistant({
    mode,
    projectSlug,
    onSubmitted: () => void track("assistant_question_submitted"),
  });
  const [input, setInput] = React.useState("");
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const loading = status === "loading";

  React.useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, status]);

  React.useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const submit = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setInput("");
    void send(trimmed);
  };

  const suggestions = getSuggestions(locale, mode);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ModeSwitch mode={mode} onChange={onChangeMode} />

      {onOpenJobPage && mode === "recruiter" && compact && (
        <button
          type="button"
          onClick={onOpenJobPage}
          className="mx-4 mt-3 mb-1 flex items-center justify-between rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
        >
          <span>{t("assistant.compareJob")}</span>
          <span aria-hidden>→</span>
        </button>
      )}

      <div
        ref={scrollRef}
        role="log"
        aria-live="polite"
        aria-label={t("assistant.logLabel")}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-4"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col justify-end gap-4">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">{t("assistant.emptyTitle")}</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("assistant.emptyBody")}
              </p>
            </div>
            <div className={cn("grid gap-2", !compact && "grid-cols-1 sm:grid-cols-2")}>
              {suggestions.map((s) => (
                <button
                  key={s.question}
                  type="button"
                  onClick={() => submit(s.question)}
                  className="rounded-lg border border-border bg-background/60 px-3 py-2.5 text-left text-xs font-medium text-foreground/80 transition-colors hover:border-primary/40 hover:bg-accent hover:text-foreground"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message, index) => (
            <MessageRow
              key={index}
              message={message}
              site={site}
              projects={projects}
              locale={locale}
              streaming={loading && index === messages.length - 1}
            />
          ))
        )}
      </div>

      {status === "error" && (
        <div className="mx-4 mb-2 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <OctagonX className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <p>{t("assistant.unavailable")}</p>
          </div>
          <button
            type="button"
            onClick={() => void retry()}
            className="inline-flex items-center gap-1 font-medium underline underline-offset-2 hover:opacity-80"
          >
            <RefreshCw className="size-3" aria-hidden />
            {t("assistant.retry")}
          </button>
        </div>
      )}

      <form
        className={cn("border-t border-border p-3 sm:p-4", compact ? "p-3" : "p-4")}
        onSubmit={(event) => {
          event.preventDefault();
          submit(input);
        }}
      >
        <div className="flex items-end gap-2">
          <label htmlFor={`ask-input-${mode}`} className="sr-only">
            {t("assistant.inputLabel")}
          </label>
          <textarea
            id={`ask-input-${mode}`}
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                const form = event.currentTarget.form;
                form?.requestSubmit();
              }
            }}
            rows={1}
            placeholder={t("assistant.placeholder")}
            className="max-h-32 min-h-[2.5rem] flex-1 resize-none rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60 focus:ring-1 focus:ring-primary/30"
          />
          {loading ? (
            <button
              type="button"
              onClick={stop}
              aria-label={t("assistant.stop")}
              className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:text-foreground"
            >
              <OctagonX className="size-4" aria-hidden />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label={t("assistant.send")}
              className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <ArrowUp className="size-4" aria-hidden />
            </button>
          )}
        </div>
        <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
          <p>{t("assistant.powered")}</p>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={clear}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors hover:text-foreground"
            >
              <Trash2 className="size-3" aria-hidden />
              {t("assistant.clear")}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function ModeSwitch({ mode, onChange }: { mode: AskMode; onChange: (m: AskMode) => void }) {
  const { locale, t } = useI18n();
  const labels = getModeLabels(locale);
  const options: { value: AskMode; label: string; hint: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { value: "explore", label: labels.explore.label, hint: labels.explore.hint, icon: Sparkles },
    { value: "recruiter", label: labels.recruiter.label, hint: labels.recruiter.hint, icon: BriefcaseIcon },
  ];
  return (
    <div
      className="flex gap-1 border-b border-border p-2 sm:p-3"
      role="group"
      aria-label={t("assistant.modeGroup")}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={mode === option.value}
          onClick={() => {
            void track("assistant_mode_" + option.value);
            onChange(option.value);
          }}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
            mode === option.value
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          )}
        >
          <option.icon className="size-3.5" aria-hidden />
          {option.label}
        </button>
      ))}
    </div>
  );
}

const BriefcaseIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <rect x="3" y="7" width="18" height="13" rx="2" />
    <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
  </svg>
);

function MessageRow({
  message,
  site,
  projects,
  locale,
  streaming,
}: {
  message: { role: "user" | "assistant"; content: string };
  site: AssistantSite;
  projects: AssistantProject[];
  locale: import("@/lib/i18n/config").Locale;
  streaming: boolean;
}) {
  const { t } = useI18n();
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary/10 px-3.5 py-2.5 text-sm leading-relaxed text-foreground">
          {message.content}
        </p>
      </div>
    );
  }

  const content = safeAssistantMarkdown(message.content, site);
  const showActions = !streaming && content.trim().length > 0;
  const actions = showActions ? buildAssistantActions(content, projects, site, locale) : [];

  return (
    <div className="flex justify-start">
      <div className="max-w-[92%] min-w-0">
        <div className="flex items-center gap-2 px-1 pb-1">
          <Sparkles className="size-3.5 text-primary" aria-hidden />
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {t("assistant.name")}
          </span>
        </div>
        <div className="min-w-0 rounded-2xl rounded-bl-sm border border-border bg-popover px-3.5 py-3 text-sm leading-relaxed text-foreground/90">
          {content ? (
            <MarkdownViewer content={content} className="text-sm" />
          ) : (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              <span>{t("assistant.thinking")}</span>
            </div>
          )}
        </div>
        {streaming && content && (
          <div className="px-1 pt-1" aria-hidden>
            <Loader2 className="size-3 animate-spin text-primary" />
          </div>
        )}
        {actions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5 px-1">
            {actions.map((action) => (
              <a
                key={action.label}
                href={action.href}
                {...(action.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                onClick={() => void track("assistant_action_clicked")}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-background/70 px-2.5 py-1 text-[11px] font-medium text-foreground/80 transition-colors hover:border-primary/50 hover:text-primary"
              >
                {action.label}
                <span aria-hidden>→</span>
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}