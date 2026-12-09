"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { Check, Languages } from "lucide-react";
import {
  LOCALES,
  LOCALE_LABELS,
  LOCALE_SHORT,
  type Locale,
} from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Language picker. The locale lives in a cookie (and a hidden `[lang]` route
 * segment), so switching just needs to persist the choice and refresh the
 * server tree — the URL never changes.
 */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function choose(next: Locale) {
    setOpen(false);
    if (next === locale) return;
    // Visit the explicit locale prefix: the proxy remembers it in a cookie and
    // redirects back to the same clean URL — no locale segment in the address.
    const target = `/${next}${pathname === "/" ? "" : pathname}`;
    router.push(`${target}${window.location.hash}`);
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <Button
        variant="ghost"
        size="sm"
        className="gap-1.5 rounded-full px-2.5 text-muted-foreground"
        aria-label={t("lang.switch")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Languages className="size-4" />
        <span className="font-mono text-xs font-medium">{LOCALE_SHORT[locale]}</span>
      </Button>

      {open && (
        <div
          role="menu"
          aria-label={t("lang.label")}
          className="absolute right-0 top-full z-50 mt-2 w-44 overflow-hidden rounded-xl border border-border bg-popover/95 p-1 shadow-xl backdrop-blur-xl"
        >
          {LOCALES.map((code) => (
            <button
              key={code}
              type="button"
              role="menuitemradio"
              aria-checked={code === locale}
              onClick={() => choose(code)}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
                code === locale
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              <span className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-muted-foreground">
                  {LOCALE_SHORT[code]}
                </span>
                {LOCALE_LABELS[code]}
              </span>
              {code === locale && <Check className="size-4 text-primary" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
