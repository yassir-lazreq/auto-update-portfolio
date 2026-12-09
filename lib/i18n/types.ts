import type { en } from "@/lib/i18n/dictionaries/en";

/** Every translation key, derived from the English dictionary. */
export type DictKey = keyof typeof en;

/** A complete dictionary: every key must exist with a string value. */
export type Dictionary = Record<DictKey, string>;
