import { defineRouting } from "next-intl/routing";

/**
 * Both languages carry a prefix: /az/…, /ru/… (the API builds the same addresses for SEO).
 * Azerbaijani is the shop's own language: content is always there, Russian falls back to it.
 */
export const routing = defineRouting({
  locales: ["az", "ru"],
  defaultLocale: "az",
  localePrefix: "always",
});

export type Locale = (typeof routing.locales)[number];
