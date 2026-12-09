import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { en } from "@/lib/i18n/dictionaries/en";
import { fr } from "@/lib/i18n/dictionaries/fr";
import type { DictKey, Dictionary } from "@/lib/i18n/types";

const dictionaries: Record<Locale, Dictionary> = { en, fr };

export type TranslateParams = Record<string, string | number>;

/** Replace `{name}` placeholders in a translated string. */
export function interpolate(template: string, params?: TranslateParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match
  );
}

/** Dictionary for a locale, falling back to the default locale. */
export function getDictionary(locale: Locale | string | undefined): Dictionary {
  if (locale === "en" || locale === "fr") return dictionaries[locale];
  return dictionaries[DEFAULT_LOCALE];
}

export type Translator = (key: DictKey, params?: TranslateParams) => string;

/**
 * Nav labels keyed by href, so the navigation is translated without changing
 * the structural `NAV_ITEMS` configuration.
 */
const NAV_LABEL_KEYS: Record<string, DictKey> = {
  "/": "nav.home",
  "/projects": "nav.projects",
  "/stats": "nav.stats",
  "/#experience": "nav.experience",
  "/#contact": "nav.contact",
};

export function navLabelKey(href: string): DictKey | null {
  return NAV_LABEL_KEYS[href] ?? null;
}

/** Build a typed translator for server components. */
export function createTranslator(locale: Locale | string | undefined): Translator {
  const dictionary = getDictionary(locale);
  return (key, params) => interpolate(dictionary[key], params);
}
