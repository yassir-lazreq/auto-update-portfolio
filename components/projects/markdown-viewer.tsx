"use client";

import * as React from "react";
import { sanitizeMarkdown } from "@/lib/sanitize";

export function MarkdownViewer({ content, className }: { content: string; className?: string }) {
  const html = React.useMemo(() => sanitizeMarkdown(content), [content]);

  return <div className={`markdown ${className ?? ""}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
