"use client";

import { Menu } from "@base-ui/react/menu";
import { CheckIcon, GlobeIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { type Locale, routing } from "@/i18n/routing";
import { cn } from "@/lib/cn";

/** Each language by its own name, as a visitor who does not read the current one looks for it. A new locale needs a line here. */
const NAMES: Record<Locale, string> = { az: "Azərbaycan", ru: "Русский" };

/**
 * A globe that opens the languages: one round button however many there are. The same address in another language —
 * a slug of the other language is answered by the API with a redirect to the right one (/ru/product/roza-krasnaya → /az/product/qirmizi-qizilgul).
 */
export function LocaleSwitch() {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations("header");

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={t("language")}
        className="flex size-10 shrink-0 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-full bg-surface text-xs font-bold uppercase hover:bg-chip-hover data-[popup-open]:bg-chip-hover"
      >
        <GlobeIcon className="size-4" />
        <span className="hidden sm:inline">{locale}</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={8} className="z-50">
          <Menu.Popup className="flex min-w-44 flex-col rounded-2xl bg-surface p-1.5 shadow-[0_8px_32px_rgba(35,33,28,0.18)] outline-none">
            {routing.locales.map((l) => (
              <Menu.LinkItem
                key={l}
                render={<Link href={pathname} locale={l} />}
                closeOnClick
                lang={l}
                aria-current={l === locale || undefined}
                className={cn(
                  "flex h-10 items-center justify-between gap-4 rounded-xl px-3 text-sm font-bold outline-none data-[highlighted]:bg-chip",
                  l !== locale && "text-muted",
                )}
              >
                {NAMES[l]}
                {l === locale && <CheckIcon className="size-4 text-accent" />}
              </Menu.LinkItem>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
