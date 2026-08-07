import { marked } from "marked";
import DOMPurify from "isomorphic-dompurify";

/**
 * Renders GitHub-flavoured Markdown to sanitized HTML.
 * Marked produces the HTML; DOMPurify strips every dangerous construct
 * (event handlers, javascript:/data: URLs, script/iframe/svg/math, inline
 * styles). Kept in lib/ so the pipeline is unit-testable.
 */
export function sanitizeMarkdown(content: string): string {
  const raw = marked.parse(content, { gfm: true, breaks: false }) as string;
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { html: true },
    FORBID_ATTR: ["style"],
  });
}