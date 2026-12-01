"use client";

import { PlusIcon, ShoppingBasketIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cart, lineKey, useCart } from "@/lib/cart";
import { cn } from "@/lib/cn";
import type { ProductCard } from "@/lib/types";
import { QuantityStepper } from "./quantity-stepper";

/**
 * The tile's "+": the product as it is shown (a flower by the stem: its default count, height and wrapping — the
 * same line its page's "Add" makes). Once that line is in the cart it becomes − how many +; another choice of the
 * product in the cart (or several) — "In the cart · N", opening the product.
 */
export function AddToCart({ product, compact = false, variant }: { product: ProductCard; compact?: boolean; variant?: "float" }) {
  if (product.type === "mix") return <BuildLink product={product} compact={compact} variant={variant} />;

  return <AddDefault product={product} compact={compact} variant={variant} />;
}

/** The mixed bouquet is put together on its page: the "+" opens it (over the list, as any product). */
function BuildLink({ product, compact, variant }: { product: ProductCard; compact: boolean; variant?: "float" }) {
  const t = useTranslations("mix");

  return (
    <Link
      href={product.path}
      scroll={false}
      aria-label={t("build")}
      className={
        variant === "float"
          ? "pointer-events-auto flex size-9 items-center justify-center rounded-full bg-surface shadow-[0_2px_10px_rgba(35,33,28,0.22)] press hover:bg-chip"
          : compact ? "flex size-10 items-center justify-center rounded-xl bg-chip press hover:bg-chip-hover" : "flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-chip font-bold press hover:bg-chip-hover"
      }
    >
      <PlusIcon className="size-5" />
      {!compact && variant !== "float" && <span className="text-sm">{t("build")}</span>}
    </Link>
  );
}

function AddDefault({ product, compact = false, variant }: { product: ProductCard; compact?: boolean; variant?: "float" }) {
  const t = useTranslations("product");
  // `?? null`: a page cached from an API without these fields (a minute after they were added) still adds the line.
  const choice = product.stems ? { stems: product.stems, stemOptionId: product.stem_option_id ?? null, packagingId: product.packaging_id ?? null } : undefined;
  const key = lineKey(product.id, choice);
  // Whatever was chosen in the product's window counts too: 51 roses in the cart, not the tile's 25, is still "in the cart".
  const lines = useCart().filter((l) => l.productId === product.id && !l.mix);
  const line = lines.length === 1 && lines[0].key === key ? lines[0] : null;

  // Another choice than the tile's (51 roses under "25 pcs"), or several: − and + here would change something the
  // tile does not show. It says how many and opens the product.
  if (lines.length > 0 && !line) return <InCart product={product} count={lines.reduce((sum, l) => sum + l.quantity, 0)} compact={compact} variant={variant} />;

  if (line) {
    if (variant === "float")
      return (
        <div className="pointer-events-auto w-full">
          <QuantityStepper lineKey={line.key} quantity={line.quantity} size="float" />
        </div>
      );

    return compact ? (
      <div className="w-32">
        <QuantityStepper lineKey={line.key} quantity={line.quantity} size="sm" />
      </div>
    ) : (
      <QuantityStepper lineKey={line.key} quantity={line.quantity} />
    );
  }

  return (
    <button
      type="button"
      aria-label={t("addOne")}
      onClick={() =>
        cart.add({
          productId: product.id,
          path: product.path,
          name: product.name,
          photo: product.photo?.thumb ?? null,
          details: product.stems ? t("pcs", { count: product.stems }) : null,
          price: product.price,
          oldPrice: product.old_price,
          choice,
        })
      }
      className={
        variant === "float"
          ? "pointer-events-auto flex size-9 items-center justify-center rounded-full bg-surface shadow-[0_2px_10px_rgba(35,33,28,0.22)] press hover:bg-chip"
          : compact ? "flex size-10 items-center justify-center rounded-xl bg-chip press hover:bg-chip-hover" : "flex h-11 w-full items-center justify-center rounded-2xl bg-chip press hover:bg-chip-hover"
      }
    >
      <PlusIcon className="size-5" />
    </button>
  );
}

/**
 * The product is in the cart in another choice than the tile shows, or in several (25 and 51 roses): − or + would
 * change what the tile does not say. It says how many and opens the product; the lines are changed in the cart.
 */
function InCart({ product, count, compact, variant }: { product: ProductCard; count: number; compact: boolean; variant?: "float" }) {
  const t = useTranslations("product");

  return (
    <Link
      href={product.path}
      scroll={false}
      aria-label={t("inCart", { count })}
      className={
        variant === "float"
          ? "pointer-events-auto flex h-9 min-w-9 items-center justify-center gap-1 rounded-full bg-surface px-3 text-sm font-bold shadow-[0_2px_10px_rgba(35,33,28,0.22)] press motion-safe:animate-fade-in hover:bg-chip"
          : cn(
              "flex items-center justify-center gap-1.5 bg-chip text-sm font-bold press motion-safe:animate-fade-in hover:bg-chip-hover",
              compact ? "h-10 w-32 rounded-xl" : "h-11 w-full rounded-2xl",
            )
      }
    >
      {variant === "float" ? (
        <>
          <ShoppingBasketIcon className="size-4" />
          {count}
        </>
      ) : (
        t("inCart", { count })
      )}
    </Link>
  );
}
