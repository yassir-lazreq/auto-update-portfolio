"use client";

import * as React from "react";
import { Eye } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { formatNumber } from "@/lib/utils";

export function ViewCounter({ slug }: { slug: string }) {
  const { t } = useI18n();
  const [views, setViews] = React.useState<number | null>(null);

  React.useEffect(() => {
    fetch(`/api/projects/${slug}/views`, { method: "POST" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.views === "number") setViews(data.views);
      })
      .catch(() => {});
  }, [slug]);

  // The slot renders immediately (em-dash placeholder) so the counter's
  // appearance doesn't shift the surrounding layout once views load.
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
      title={t("views.title")}
    >
      <Eye className="size-3.5" />
      {views === null ? "–" : t("views.count", { count: formatNumber(views) })}
    </span>
  );
}
