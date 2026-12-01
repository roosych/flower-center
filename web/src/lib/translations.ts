import type { Locale } from "@/i18n/config";

/** Content languages, Azerbaijani first: it is required, Russian falls back to it on the storefront. */
export const CONTENT_LOCALES = ["az", "ru"] as const satisfies readonly Locale[];
export type ContentLocale = (typeof CONTENT_LOCALES)[number];

/** A text in both content languages, as the API sends and takes it: {"az": "…", "ru": "…"}. */
export type Translated = Partial<Record<ContentLocale, string>>;

/** The text in a language, else in Azerbaijani (what the storefront shows). */
export const pick = (value: Translated | null | undefined, locale: ContentLocale) => value?.[locale] || value?.az || "";
