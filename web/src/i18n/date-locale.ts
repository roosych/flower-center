"use client";

import type { Locale as DateFnsLocale } from "date-fns";
import { az, ru } from "date-fns/locale";
import { useLocale } from "next-intl";
import type { Locale } from "./config";

const DATE_FNS: Record<Locale, DateFnsLocale> = { ru, az };

/** The date-fns locale of the panel's language, for `format(…, { locale })` and the calendar. */
export function useDateLocale(): DateFnsLocale {
  return DATE_FNS[useLocale()] ?? ru;
}
