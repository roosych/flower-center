import { format, formatDistanceToNowStrict, type Locale as DateFnsLocale } from "date-fns";
import { az, ru } from "date-fns/locale";

/**
 * Dates read 02.11.1988 (with time 02.11.1988, 14:30); relative times ("5 минут назад") in the panel's language.
 * date-fns, not Intl: browsers often ship without Azerbaijani date names and fall back to "2026 M11 25".
 * Providers sets the language before anything formats a date.
 */
const LOCALES: Record<string, DateFnsLocale> = { ru, az };
let locale: DateFnsLocale = ru;

export const setDateLocale = (code: string) => {
  locale = LOCALES[code] ?? ru;
};

/** The owner's format everywhere: 02.11.1988 and 02.11.1988, 14:30. */
export const DATE_FORMAT = "dd.MM.yyyy";

export const dateTime = (iso: string | null | undefined) => (iso ? format(new Date(iso), `${DATE_FORMAT}, HH:mm`) : "—");

export const date = (iso: string | null | undefined) => (iso ? format(new Date(iso), DATE_FORMAT) : "—");

/** "5 минут назад": for "last seen" columns. Under a minute reads as "just now". */
export function relative(iso: string | null | undefined) {
  if (!iso) return "—";
  const when = new Date(iso);
  if (Math.abs(Date.now() - when.getTime()) < 60_000) return locale === az ? "indicə" : "только что";

  return formatDistanceToNowStrict(when, { locale, addSuffix: true });
}

/** "пн, 02.12": a day in short lists and charts. Takes a "2026-12-02" date. */
export const weekday = (day: string) => format(new Date(`${day}T00:00:00`), "EEEEEE, dd.MM", { locale });

/** "вторник, 01.12.2026": today on the home page. */
export const longDay = (when: Date = new Date()) => format(when, `EEEE, ${DATE_FORMAT}`, { locale });
