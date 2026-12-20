"use client";

import * as React from "react";
import { timeAgo } from "@/lib/utils";

/**
 * Relative timestamps depend on `Date.now()`, which drifts between static
 * generation and hydration on cached pages. Render a stable placeholder on the
 * server and during hydration, then switch to the live label after mount and
 * keep it fresh while the page stays open.
 */
export function TimeAgo({
  iso,
  className,
}: {
  iso: string | null | undefined;
  className?: string;
}) {
  const [label, setLabel] = React.useState<string | null>(null);

  React.useEffect(() => {
    const refresh = () => setLabel(timeAgo(iso));
    const kick = window.setTimeout(refresh, 0);
    const id = window.setInterval(refresh, 60_000);
    return () => {
      window.clearTimeout(kick);
      window.clearInterval(id);
    };
  }, [iso]);

  return (
    <span className={className}>{label ?? "—"}</span>
  );
}
