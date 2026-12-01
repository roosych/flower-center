import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { DEFAULT_LOCALE, LOCALE_COOKIE, type Locale, isLocale } from "./config";

type Messages = Record<string, unknown>;

/** The locale's messages laid over Russian, so a key not translated yet still reads in Russian. */
function withFallback(base: Messages, overrides: Messages): Messages {
  const merged: Messages = { ...base };
  for (const [key, value] of Object.entries(overrides)) {
    const fallback = base[key];
    merged[key] =
      value && typeof value === "object" && fallback && typeof fallback === "object"
        ? withFallback(fallback as Messages, value as Messages)
        : value === "" ? fallback : value;
  }

  return merged;
}

/** The language picked before (cookie), else the browser's first language we speak, else Russian. */
async function requestedLocale(): Promise<Locale> {
  const picked = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(picked)) return picked;

  const accepted = (await headers()).get("accept-language") ?? "";
  for (const part of accepted.split(",")) {
    const code = part.split(";")[0].trim().slice(0, 2).toLowerCase();
    if (isLocale(code)) return code;
  }

  return DEFAULT_LOCALE;
}

export default getRequestConfig(async () => {
  const locale = await requestedLocale();
  const source = (await import("../../messages/ru.json")).default as Messages;
  const messages = locale === DEFAULT_LOCALE ? source : withFallback(source, (await import(`../../messages/${locale}.json`)).default);

  return { locale, messages };
});
