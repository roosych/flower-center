"use client";

import { Popover } from "@base-ui/react/popover";
import { ShoppingBasketIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useLineName } from "@/components/cart-line-name";
import { useState } from "react";
import { Money } from "./price";
import { cart, cartTotals, useCart, useCartAdded } from "@/lib/cart";
import { CartLinePhoto } from "@/components/cart-line-photo";

const THUMBS = 5;

/**
 * The cart in the header. Only with something in it (decided 2026-11-27): an empty cart has nowhere to lead, and
 * the button showing up with the first product tells the visitor it was added. A click opens a small card (as the
 * sample site does): what is in the cart, "Back to the shop" or "Place the order"; the checkout is one more click.
 */
export function CartButton() {
  const t = useTranslations("cart");
  const nameOf = useLineName();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  // Empty on the server and until the browser has read the saved cart: nothing shows until then either.
  const lines = useCart();
  const added = useCartAdded();
  const { count, total } = cartTotals(lines);
  if (count === 0) return null;

  const more = lines.length - THUMBS;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="press flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 py-2.5 whitespace-nowrap sm:gap-2 sm:px-4 text-sm font-bold text-primary-ink hover:bg-primary-hover data-[popup-open]:bg-primary-hover">
        {/* Something added: the basket jumps and the count rolls in (keyed by the addition, so each one replays it). */}
        <ShoppingBasketIcon key={`i${added}`} className={added ? "size-4 motion-safe:animate-bump" : "size-4"} />
        <Money value={total} />
        <span className="overflow-hidden rounded-full bg-white/25 px-1.5 text-xs">
          <span key={`c${added}`} className={added ? "inline-block motion-safe:animate-tick" : "inline-block"}>
            {count}
          </span>
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={10} className="z-40">
          <Popover.Popup className="w-[22rem] max-w-[calc(100vw-2rem)] rounded-[1.75rem] bg-surface p-5 shadow-[0_12px_40px_rgb(0_0_0/0.18)] outline-none transition-[opacity,translate] duration-150 data-[ending-style]:-translate-y-1 data-[ending-style]:opacity-0 data-[starting-style]:-translate-y-1 data-[starting-style]:opacity-0">
            <div className="flex items-center justify-between gap-3">
              <Popover.Title className="font-display text-2xl font-bold">{t("title")}</Popover.Title>
              <button
                type="button"
                onClick={() => cart.clear()}
                aria-label={t("clear")}
                title={t("clear")}
                className="-my-1 flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-chip hover:text-ink"
              >
                <Trash2Icon className="size-5" />
              </button>
            </div>
            <p className="text-sm text-muted">
              {t("items", { count })} · <Money value={total} />
            </p>

            <ul className="mt-3 flex gap-2">
              {lines.slice(0, THUMBS).map((line) => (
                <li key={line.key} className="relative size-14 shrink-0 overflow-hidden rounded-2xl bg-chip" title={nameOf(line)}>
                  <CartLinePhoto line={line} px={56} alt={nameOf(line)} />
                  {line.quantity > 1 && (
                    <span className="absolute right-1 bottom-1 rounded-full bg-ink/70 px-1.5 text-[11px] font-bold text-surface">
                      {line.quantity}
                    </span>
                  )}
                </li>
              ))}
              {more > 0 && (
                <li className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-chip text-sm font-bold text-muted">+{more}</li>
              )}
            </ul>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <Popover.Close className="press h-11 rounded-full bg-chip text-sm font-bold hover:bg-chip-hover">{t("toShop")}</Popover.Close>
              <Link
                href={`/${locale}/checkout`}
                onClick={() => setOpen(false)}
                className="press flex h-11 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-ink hover:bg-primary-hover"
              >
                {t("checkout")}
              </Link>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
