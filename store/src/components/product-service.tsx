"use client";

import { CameraIcon, MessageCircleIcon, PhoneIcon, TruckIcon, WalletIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { type ChosenTime, firstOpenTime, useDayLabel } from "./checkout/time-dialog";

/**
 * Under a product's price: what a visitor asks before buying flowers — when they can come, how to pay, whom to ask.
 * Only facts the shop already keeps (the delivery schedule, the payment methods, the contacts); no promises made up
 * here. The nearest window is asked by the browser (the page is cached, "today" must be today), the same request the
 * checkout makes first, so going on to the checkout reuses it.
 */
export function ProductService({
  payments,
  phone,
  phoneLabel,
  whatsapp,
  photoNote = null,
}: {
  payments: string[];
  phone: string | null;
  phoneLabel: string | null;
  whatsapp: string | null;
  /** The shop's own words (settings) that the bouquet is made by hand and may differ from its photo. */
  photoNote?: string | null;
}) {
  const t = useTranslations("product.service");
  const locale = useLocale();
  const dayLabel = useDayLabel();
  // undefined: still asking; null: nothing open in the next days (the line is left out).
  const [nearest, setNearest] = useState<ChosenTime | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    firstOpenTime(locale, null).then((time) => live && setNearest(time));

    return () => {
      live = false;
    };
  }, [locale]);

  return (
    <ul className="flex flex-col gap-2.5 rounded-2xl bg-page p-4 text-sm">
      {nearest !== null && (
        <Line icon={<TruckIcon className="size-4" />}>
          {t("delivery")}{" "}
          {nearest === undefined ? (
            <span className="inline-block h-3.5 w-28 animate-pulse rounded bg-chip-hover align-middle" />
          ) : (
            <b className="font-bold motion-safe:animate-fade-in">
              {dayLabel(nearest.date).toLowerCase()}, <span className="whitespace-nowrap">{nearest.slot.from}–{nearest.slot.to}</span>
            </b>
          )}
        </Line>
      )}
      {payments.length > 0 && (
        <Line icon={<WalletIcon className="size-4" />}>
          {t("payment")} <b className="font-bold">{payments.join(", ").toLowerCase()}</b>
        </Line>
      )}
      {phone && (
        <Line icon={<PhoneIcon className="size-4" />}>
          {t("question")}{" "}
          <a href={`tel:${phone}`} className="font-bold whitespace-nowrap underline-offset-4 hover:underline">
            {phoneLabel ?? phone}
          </a>
          {whatsapp && (
            <>
              {" "}
              {t("or")}{" "}
              <a
                href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold whitespace-nowrap underline-offset-4 hover:underline"
              >
                {/* An inline icon, not inline-flex: a flex box sits on the icon's bottom edge and lifts the word above the line. */}
                <MessageCircleIcon className="mr-1 inline size-3.5 align-[-0.15em]" />
                WhatsApp
              </a>
            </>
          )}
        </Line>
      )}
      {photoNote && (
        <Line icon={<CameraIcon className="size-4" />}>
          <span className="text-muted">{photoNote}</span>
        </Line>
      )}
    </ul>
  );
}

function Line({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="mt-px flex size-5 shrink-0 items-center justify-center text-olive">{icon}</span>
      <span className="leading-snug">{children}</span>
    </li>
  );
}
