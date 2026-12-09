/**
 * Locale primitives shared by the proxy, the server helpers and the client
 * provider. Kept dependency-free so it can run in the edge runtime.
 */
export const LOCALES = ["fr", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/** Locale used when nothing better is known. */
export const DEFAULT_LOCALE: Locale = "fr";

/** Cookie that remembers the visitor's explicit choice. */
export const LOCALE_COOKIE = "portfolio-locale";

/** One year, in seconds. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Coerce anything (route param, cookie, env) into a supported locale. */
export function normalizeLocale(value: unknown): Locale {
  if (typeof value !== "string") return DEFAULT_LOCALE;
  const base = value.toLowerCase().split(/[-_]/)[0];
  return isLocale(base) ? base : DEFAULT_LOCALE;
}

/**
 * Pick the best supported locale from an `Accept-Language` header. Falls back
 * to {@link DEFAULT_LOCALE}; `*` and unknown languages are ignored.
 */
export function detectLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;

  const entries = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      const quality = q ? Number.parseFloat(q.split("=")[1]) : 1;
      return { tag: tag.trim().toLowerCase(), quality: Number.isFinite(quality) ? quality : 1 };
    })
    .filter((entry) => entry.tag && entry.tag !== "*" && entry.quality > 0)
    .sort((a, b) => b.quality - a.quality);

  for (const { tag } of entries) {
    const base = tag.split("-")[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

/** Human labels for the language switcher. */
export const LOCALE_LABELS: Record<Locale, string> = {
  fr: "Français",
  en: "English",
};

/** Short uppercase codes for the switcher button. */
export const LOCALE_SHORT: Record<Locale, string> = {
  fr: "FR",
  en: "EN",
};

/** `hreflang`/OpenGraph locale code, e.g. `fr_MA`. */
export const LOCALE_TAGS: Record<Locale, string> = {
  fr: "fr_MA",
  en: "en_US",
};

/**
 * Strip a leading locale segment from a pathname so components can compare
 * `/fr/projects` and `/projects` (or the visible URL) uniformly.
 */
export function stripLocale(pathname: string): string {
  const match = pathname.match(/^\/(fr|en)(?=\/|$)/);
  if (!match) return pathname;
  const rest = pathname.slice(match[0].length);
  return rest === "" ? "/" : rest;
}

/** Prefix an internal path with a locale (`/projects` → `/fr/projects`). */
export function withLocale(locale: Locale, path: string): string {
  if (!path.startsWith("/")) return path;
  if (path === "/") return `/${locale}`;
  return `/${locale}${path}`;
}
