/**
 * Extract the og:image URL from an HTML document.
 *
 * The two regexes cover both attribute orders (`property` before `content`
 * and vice versa) so the extraction is order-independent. Returns null when
 * no og:image meta tag exists.
 */
export function extractOgImage(html: string): string | null {
  return (
    html.match(
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i
    )?.[1] ??
    html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i
    )?.[1]
  ) ?? null;
}
