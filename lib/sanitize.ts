import { marked } from "marked";
import sanitizeHtml from "sanitize-html";

/**
 * Renders GitHub-flavoured Markdown to sanitized HTML.
 *
 * `marked` produces the HTML; `sanitize-html` keeps only an allow-listed subset
 * of tags and attributes (no event handlers, no `style`, no `javascript:` or
 * `data:` URLs, no script/iframe/svg/math). It is pure JavaScript, so the same
 * pipeline runs in the browser and in the server render.
 *
 * This used to go through `isomorphic-dompurify`, which needs `jsdom` on the
 * server. `jsdom` depends on a package that ships as ESM and is loaded with a
 * plain `require()`, which the Vercel Node runtime refuses — every project page
 * that had a README to render failed with a 500 for that reason alone.
 */
const ALLOWED_TAGS = [
  ...sanitizeHtml.defaults.allowedTags,
  "img",
  "details",
  "summary",
  "kbd",
  "sup",
  "sub",
  "del",
  "ins",
  "figure",
  "figcaption",
];

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    ...sanitizeHtml.defaults.allowedAttributes,
    a: ["href", "name", "title"],
    img: ["src", "alt", "title", "width", "height", "loading"],
    code: ["class"],
    span: ["class"],
    div: ["class", "align"],
    p: ["align"],
    details: ["open"],
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesByTag: { img: ["http", "https"] },
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
  // Links open in a new tab without handing the opener over to the target site.
  transformTags: {
    a: (tagName, attribs) => {
      const href = attribs.href ?? "";
      const external = /^https?:\/\//i.test(href);
      return {
        tagName,
        attribs: external
          ? { ...attribs, target: "_blank", rel: "noopener noreferrer nofollow" }
          : attribs,
      };
    },
  },
};

export function sanitizeMarkdown(content: string): string {
  const raw = marked.parse(content, { gfm: true, breaks: false }) as string;
  return sanitizeHtml(raw, OPTIONS);
}
