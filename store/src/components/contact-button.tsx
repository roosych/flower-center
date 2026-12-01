"use client";

import { Popover } from "@base-ui/react/popover";
import { MessageCircleIcon, PhoneIcon } from "lucide-react";
import { useTranslations } from "next-intl";

/**
 * Call or write: one round button in the header (the number and "WhatsApp" side by side took the room of the search
 * in the middle). It opens a small card: the number — a tap calls — and WhatsApp — a tap opens the chat.
 */
export function ContactButton({ phone, phoneLabel, whatsapp }: { phone: string | null; phoneLabel: string | null; whatsapp: string | null }) {
  const t = useTranslations("header");
  if (!phone && !whatsapp) return null;

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={t("contact")}
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface hover:bg-chip-hover data-[popup-open]:bg-chip-hover"
      >
        <PhoneIcon className="size-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} className="z-50">
          <Popover.Popup className="flex w-64 flex-col gap-1 rounded-3xl bg-surface p-2 shadow-[0_12px_40px_rgb(0_0_0/0.18)] outline-none transition-[opacity,translate] duration-150 data-[ending-style]:-translate-y-1 data-[ending-style]:opacity-0 data-[starting-style]:-translate-y-1 data-[starting-style]:opacity-0">
            <Popover.Title className="px-3 pt-2 pb-1 text-sm font-bold text-muted">{t("contact")}</Popover.Title>
            {phone && (
              <a href={`tel:${phone}`} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-chip">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-ink">
                  <PhoneIcon className="size-4" />
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="font-bold tabular-nums">{phoneLabel}</span>
                  <span className="text-xs text-muted">{t("callHint")}</span>
                </span>
              </a>
            )}
            {whatsapp && (
              <a href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-chip">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-white">
                  <MessageCircleIcon className="size-4" />
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="font-bold">{t("whatsapp")}</span>
                  <span className="text-xs text-muted">{t("whatsappHint")}</span>
                </span>
              </a>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
