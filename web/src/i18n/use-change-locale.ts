"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { api } from "@/lib/api/client";
import { LOCALE_COOKIE, type Locale } from "./config";

/** Remembers the language for the server, which renders the next pages in it. */
function rememberLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

/** Switches the panel to a language and saves it on the person's account, so every device follows. */
export function useChangeLocale() {
  const router = useRouter();
  const queryClient = useQueryClient();

  return async (locale: Locale) => {
    rememberLocale(locale);
    await api("/me", { method: "PATCH", body: JSON.stringify({ locale }) }).catch(() => undefined);
    // Lists come back with labels (permission names, errors) in the new language.
    queryClient.invalidateQueries();
    router.refresh();
  };
}

/** A language picked on another device wins over this browser's cookie once the person is known. */
export function useLocaleSync() {
  const router = useRouter();
  const current = useLocale();
  const saved = useCurrentUser().data?.locale;

  useEffect(() => {
    if (saved && saved !== current) {
      rememberLocale(saved);
      router.refresh();
    }
  }, [saved, current, router]);
}
