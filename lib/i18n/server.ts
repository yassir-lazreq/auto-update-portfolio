import { lang } from "next/root-params";
import { normalizeLocale, type Locale } from "@/lib/i18n/config";
import { createTranslator, type Translator } from "@/lib/i18n/dictionary";

/**
 * Active locale for the current request. Read from the `[lang]` root parameter
 * so pages stay statically rendered (no `cookies()` access in the layout).
 */
export async function getLocale(): Promise<Locale> {
  return normalizeLocale(await lang());
}

/** Locale plus a ready-to-use translator for server components. */
export async function getTranslator(): Promise<{ locale: Locale; t: Translator }> {
  const locale = await getLocale();
  return { locale, t: createTranslator(locale) };
}
