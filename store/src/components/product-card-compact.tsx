import { FadeImage } from "./fade-image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ProductCard } from "@/lib/types";
import { AddToCart } from "./add-to-cart";
import { Price } from "./price";
import { ProductBadges } from "./product-badges";
import { MixPlaceholder } from "./product-card";

/** A product sideways, for "Anything else?" under a product: photo on the left, price and name, "+" in the corner. */
export async function ProductCardCompact({ product }: { product: ProductCard }) {
  const t = await getTranslations("product");

  return (
    <article className="flex h-full gap-3 rounded-[var(--radius-card)] bg-surface p-2">
      <Link href={product.path} scroll={false} className="relative aspect-square w-36 shrink-0 overflow-hidden rounded-[1.1rem] bg-chip">
        {!product.photo && product.type === "mix" && <MixPlaceholder />}
        {product.photo && <FadeImage src={product.photo.card} alt={product.photo.alt ?? product.name} fill sizes="144px" className="object-cover" />}
        <ProductBadges badges={product.badges} className="absolute top-1.5 left-1.5" />
        {product.sale_percent && (
          <span className="absolute right-1.5 bottom-1.5 rounded-md bg-accent px-1.5 py-0.5 text-xs font-bold text-white">−{product.sale_percent}%</span>
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1 py-1 pr-1">
        <Price price={product.price} oldPrice={product.old_price} size="sm" from={product.type === "mix" ? { before: t("fromBefore"), after: t("fromAfter") } : undefined} />
        <Link href={product.path} scroll={false} className="line-clamp-2 text-[15px] leading-snug hover:underline">
          {product.name}
          {product.stems && <span className="text-muted"> · {t("pcs", { count: product.stems })}</span>}
        </Link>
        <div className="mt-auto flex justify-end">
          <AddToCart product={product} compact />
        </div>
      </div>
    </article>
  );
}
