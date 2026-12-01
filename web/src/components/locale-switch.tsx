"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { LOCALE_COOKIE, LOCALES } from "@/i18n/config";
import { cn } from "@/lib/utils";

/** RU | AZ on the pages before sign-in; inside the panel the choice lives in the user menu and on the account. */
export function LocaleSwitch() {
  const current = useLocale();
  const router = useRouter();

  return (
    <div className="flex shrink-0 rounded-lg border p-0.5 text-xs font-medium">
      {LOCALES.map((locale) => (
        <button
          key={locale}
          type="button"
          aria-pressed={locale === current}
          onClick={() => {
            document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
            router.refresh();
          }}
          className={cn(
            "rounded-md px-2 py-1 uppercase transition-colors",
            locale === current ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {locale}
        </button>
      ))}
    </div>
  );
}
