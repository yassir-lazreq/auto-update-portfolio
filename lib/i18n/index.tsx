"use client";

import * as React from "react";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary, interpolate, type Translator } from "@/lib/i18n/dictionary";

type I18nValue = {
  locale: Locale;
  /** Translate a key, interpolating `{placeholder}` values. */
  t: Translator;
};

const I18nContext = React.createContext<I18nValue | null>(null);

/**
 * Feeds the active locale and translator to client components. The locale is
 * resolved on the server from the `[lang]` segment (set by the proxy), so the
 * first paint and the hydrated tree always agree.
 */
export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  const value = React.useMemo<I18nValue>(() => {
    const dictionary = getDictionary(locale);
    return {
      locale,
      t: (key, params) => interpolate(dictionary[key], params),
    };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = React.useContext(I18nContext);
  if (!value) {
    throw new Error("useI18n must be used within an <I18nProvider>");
  }
  return value;
}
