"use client";

import * as React from "react";
import { marked } from "marked";
import DOMPurify from "isomorphic-dompurify";

export function MarkdownViewer({ content, className }: { content: string; className?: string }) {
  const html = React.useMemo(() => {
    const raw = marked.parse(content, { gfm: true, breaks: false }) as string;
    const clean = DOMPurify.sanitize(raw, {
      USE_PROFILES: { html: true },
    });
    return clean;
  }, [content]);

  return <div className={`markdown ${className ?? ""}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
