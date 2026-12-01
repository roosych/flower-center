/**
 * Languages of the admin panel. Russian is the source: every key lives in messages/ru.json,
 * and a key Azerbaijani has not translated yet shows in Russian.
 */
export const LOCALES = ["ru", "az"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "ru";

/** Read by the server on every request; the person's choice is also saved on their account. */
export const LOCALE_COOKIE = "gl_locale";

/** How each language names itself in the switcher. */
export const LOCALE_NAMES: Record<Locale, string> = {
  ru: "Русский",
  az: "Azərbaycanca",
};

export const isLocale = (value: unknown): value is Locale =>
  typeof value === "string" && (LOCALES as readonly string[]).includes(value);
