"use client";

import { ShoppingBasketIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { cartTotals, useCart, useCartAdded } from "@/lib/cart";
import { Money } from "./price";

/**
 * The cart on a phone (as in the sample app): a big button at the bottom right with the sum, straight to the checkout,
 * in place of the header button (CartButton, from `sm`). Only with something in the cart; a product and the checkout have
 * their own bars at the bottom, so there only the room under the footer.
 * A strip of the same height under the footer keeps the button off the page's last lines.
 */
export function CartBar() {
  const t = useTranslations("cart");
  const locale = useLocale();
  const pathname = usePathname();
  const { count, total } = cartTotals(useCart());
  const added = useCartAdded();
  // A product has its own bar with the price and the button (ProductDetails): the room under the footer, no button.
  const product = pathname.includes("/product/");
  // The checkout pins its own bar with the total and the button (CheckoutForm): the room, no button.
  const checkout = pathname.endsWith("/checkout");
  if (count === 0 && !product && !checkout) return null;

  return (
    <>
      <div aria-hidden className="h-24 bg-surface sm:hidden" />
      {!product && !checkout && (
        <Link
          href={`/${locale}/checkout`}
          aria-label={`${t("checkout")} · ${t("items", { count })}`}
          className="press fixed right-4 bottom-4 z-30 flex h-14 motion-safe:animate-pop-in items-center gap-2.5 rounded-full bg-primary pr-4 pl-6 font-display text-xl font-bold text-primary-ink shadow-[0_8px_24px_color-mix(in_srgb,var(--primary)_35%,transparent)] hover:bg-primary-hover sm:hidden"
        >
          <Money value={total} />
          <span key={added} className={added ? "relative motion-safe:animate-bump" : "relative"}>
            <ShoppingBasketIcon className="size-6" />
            <span className="absolute -top-1.5 -right-2 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-surface px-1 font-sans text-[11px] text-primary">
              {count}
            </span>
          </span>
        </Link>
      )}
    </>
  );
}
