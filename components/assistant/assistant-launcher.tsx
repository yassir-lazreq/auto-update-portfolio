"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { track } from "@vercel/analytics/react";
import { Sparkles } from "lucide-react";
import type { AssistantProject, AssistantSite } from "@/components/assistant/assistant-data";
import { useI18n } from "@/lib/i18n";

/**
 * Floating "Ask Yassir" button. The panel itself is loaded only when opened,
 * keeping the initial bundle lean.
 */
const AssistantDialog = dynamic(() => import("@/components/assistant/assistant-dialog"), {
  ssr: false,
  loading: () => null,
});

export function AssistantLauncher({
  site,
  projects,
}: {
  site: AssistantSite;
  projects: AssistantProject[];
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [open, setOpen] = React.useState(false);
  const [activePathname, setActivePathname] = React.useState(pathname);

  // Navigating to a new page resets the panel (fresh conversation context).
  if (pathname !== activePathname) {
    setActivePathname(pathname);
    setOpen(false);
  }

  const projectSlug = React.useMemo(() => {
    if (!pathname) return null;
    const match = pathname.match(/^\/projects\/([^/]+)$/);
    if (!match) return null;
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return null;
    }
  }, [pathname]);

  React.useEffect(() => {
    if (open) void track("assistant_opened");
  }, [open]);

  return (
    <>
      {open && (
        <AssistantDialog
          site={site}
          projects={projects}
          projectSlug={projectSlug}
          onClose={() => setOpen(false)}
        />
      )}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={open ? t("assistant.close") : t("assistant.open")}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-border bg-background/85 px-4 py-2.5 text-sm font-medium text-foreground shadow-lg shadow-black/10 backdrop-blur transition-colors hover:border-primary/50 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Sparkles className="size-4 text-primary" aria-hidden />
        {t("assistant.name")}
      </button>
    </>
  );
}