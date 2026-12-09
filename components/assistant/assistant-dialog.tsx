"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { AssistantChat } from "@/components/assistant/assistant-chat";
import type { AskMode, AssistantProject, AssistantSite } from "@/components/assistant/assistant-data";

/**
 * Side sheet (right) on desktop, full height on mobile. Radix Dialog gives
 * focus trap, Escape-to-close, scroll lock and accessible semantics.
 */
export default function AssistantDialog({
  site,
  projects,
  projectSlug,
  onClose,
}: {
  site: AssistantSite;
  projects: AssistantProject[];
  projectSlug: string | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [mode, setMode] = React.useState<AskMode>("explore");

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col border-l border-border bg-background shadow-2xl outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right sm:w-[420px]"
        >
          <div className="flex items-start justify-between gap-4 border-b border-border px-4 py-4 sm:px-5">
            <div>
              <DialogPrimitive.Title className="flex items-center gap-2 text-base font-semibold tracking-tight">
                {t("assistant.name")}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="mt-0.5 text-xs text-muted-foreground">
                {t("assistant.dialogDescription")}
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close
              aria-label={t("assistant.closePanel")}
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" />
            </DialogPrimitive.Close>
          </div>

          <AssistantChat
            site={site}
            projects={projects}
            mode={mode}
            onChangeMode={setMode}
            projectSlug={projectSlug}
            compact
            autoFocus
            onOpenJobPage={() => router.push("/ask?job=1&mode=recruiter")}
          />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}