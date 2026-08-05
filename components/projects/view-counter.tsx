"use client";

import * as React from "react";
import { Eye } from "lucide-react";
import { formatNumber } from "@/lib/utils";

export function ViewCounter({ slug }: { slug: string }) {
  const [views, setViews] = React.useState<number | null>(null);

  React.useEffect(() => {
    fetch(`/api/projects/${slug}/views`, { method: "POST" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.views === "number") setViews(data.views);
      })
      .catch(() => {});
  }, [slug]);

  if (views === null) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" title="Page views">
      <Eye className="size-3.5" />
      {formatNumber(views)} views
    </span>
  );
}
