"use client";

import { MinusIcon, PlusIcon, ShoppingBasketIcon, Trash2Icon, XIcon } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useLineName } from "@/components/cart-line-name";
import { cart, cartTotals, type CartLine, useCart, useCartReady } from "@/lib/cart";
import { cn } from "@/lib/cn";
import { Money } from "./price";
import { CartLinesSkeleton } from "./skeletons";
import { CartLinePhoto } from "@/components/cart-line-photo";
import { CartRowShell, useLineRemoval } from "@/components/cart-row-shell";

/** The cart on the right of every page (wide screens), and the cart on the checkout page. */
export function CartPanel({ className, withCheckout = true }: { className?: string; withCheckout?: boolean }) {
  const t = useTranslations("cart");
  const locale = useLocale();
  const lines = useCart();
  const ready = useCartReady();
  const { count, total, before } = cartTotals(lines);

  return (
    <section className={cn("sticky top-24 flex max-h-[calc(100vh-7rem)] flex-col rounded-[var(--radius-card)] bg-surface p-5", className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-2xl font-bold">{t("title")}</h2>
        {count > 0 && (
          <button
            type="button"
            onClick={() => cart.clear()}
            aria-label={t("clear")}
            title={t("clear")}
            className="-mr-1.5 flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-chip hover:text-ink"
          >
            <Trash2Icon className="size-4" />
          </button>
        )}
      </div>

      {!ready ? (
        <CartLinesSkeleton />
      ) : count === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-14 text-center">
          <span className="flex size-24 items-center justify-center rounded-full bg-accent-soft">
            <ShoppingBasketIcon className="size-10 text-accent" strokeWidth={1.5} />
          </span>
          <p className="font-display text-xl font-bold">{t("emptyTitle")}</p>
          <p className="max-w-60 text-sm text-muted">{t("emptyText")}</p>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted">{t("items", { count })}</p>
          <ul className="-mx-2 mt-3 flex-1 divide-y divide-line overflow-y-auto px-2">
            {lines.map((line) => (
              <CartRow key={line.key} line={line} />
            ))}
          </ul>
          <div className="mt-4 border-t border-line pt-4">
            <div className="flex items-baseline justify-between">
              <span className="font-bold">{t("total")}</span>
              <span className="text-right">
                {before > total && <s className="mr-2 text-sm text-muted"><Money value={before} /></s>}
                <span className="font-display text-2xl font-bold">
                  <Money value={total} />
                </span>
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">{t("note")}</p>
            {withCheckout && (
              <Link
                href={`/${locale}/checkout`}
                className="press mt-4 flex h-13 items-center justify-center rounded-2xl bg-primary font-bold text-primary-ink hover:bg-primary-hover"
              >
                {t("checkout")}
              </Link>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function CartRow({ line }: { line: CartLine }) {
  const t = useTranslations("cart");
  const nameOf = useLineName();
  const { leaving, remove } = useLineRemoval(line.key);

  return (
    <CartRowShell leaving={leaving} className="flex gap-3 py-3">
      <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-chip">
        <CartLinePhoto line={line} px={64} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start gap-1">
          <Link href={line.path} className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug font-semibold hover:underline">
            {nameOf(line)}
          </Link>
          <RemoveButton label={t("remove")} onClick={remove} />
        </div>
        {line.details && <span className="text-xs text-muted">{line.details}</span>}
        <div className="mt-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <StepButton label={t("minus")} onClick={() => (line.quantity > 1 ? cart.setQuantity(line.key, line.quantity - 1) : remove())}>
              <MinusIcon className="size-3.5" />
            </StepButton>
            <span className="w-6 overflow-hidden text-center text-sm font-bold tabular-nums">
              <span key={line.quantity} className="inline-block motion-safe:animate-tick">{line.quantity}</span>
            </span>
            <StepButton label={t("plus")} onClick={() => cart.setQuantity(line.key, line.quantity + 1)}>
              <PlusIcon className="size-3.5" />
            </StepButton>
          </div>
          <span className="text-right text-sm leading-tight">
            {line.oldPrice && <s className="block text-xs text-muted"><Money value={line.oldPrice * line.quantity} /></s>}
            <span className="font-bold"><Money value={line.price * line.quantity} /></span>
          </span>
        </div>
      </div>
    </CartRowShell>
  );
}

function StepButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="press flex size-8 items-center justify-center rounded-lg bg-chip hover:bg-chip-hover"
    >
      {children}
    </button>
  );
}

/** Takes the whole line out at once (− only goes one at a time). */
export function RemoveButton({ label, onClick, className }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn("press -mt-1 -mr-1.5 flex size-7 shrink-0 items-center justify-center rounded-full text-muted hover:bg-chip hover:text-ink", className)}
    >
      <XIcon className="size-4" />
    </button>
  );
}
