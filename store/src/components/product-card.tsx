import { SparklesIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ProductCard as Card } from "@/lib/types";
import { AddToCart } from "./add-to-cart";
import { FadeImage } from "./fade-image";
import { Price } from "./price";
import { ProductBadges } from "./product-badges";

const SIZES = "(min-width: 1280px) 220px, (min-width: 640px) 33vw, 34vw";

/**
 * A product tile: square photo (the second photo on hover), the price, the name and a "+" that puts the default choice
 * into the cart. The tile opens the product over the page. Not async: the live search (in the browser) draws it too.
 *
 * Wide screens: a white card, −N% at the photo's corner, a wide "+" under the text. A phone (three in a row, as in the
 * sample app): no card, a round "+" over the photo's corner (it turns into − N + there), −N% beside the marks at the top.
 */
export function ProductCard({ product }: { product: Card }) {
  const t = useTranslations("product");
  const sale = product.sale_percent ? `−${product.sale_percent}%` : null;

  return (
    <article className="group flex h-full flex-col sm:rounded-[var(--radius-card)] sm:bg-surface sm:p-2 sm:transition-shadow sm:hover:shadow-[0_8px_30px_rgba(35,33,28,0.08)]">
      <div className="relative">
        {/* The photo and the text are two links to one place: a button may not sit inside a link. */}
        <Link href={product.path} scroll={false} tabIndex={-1} aria-hidden className="block">
          <div className="relative aspect-square overflow-hidden rounded-2xl bg-chip sm:rounded-[1.1rem]">
            {!product.photo && product.type === "mix" && <MixPlaceholder />}
            {product.photo && (
              <FadeImage
                src={product.photo.card}
                alt=""
                fill
                sizes={SIZES}
                className={`object-cover sm:group-hover:scale-[1.04] ${product.photo_hover ? "group-hover:opacity-0" : ""}`}
              />
            )}
            {product.photo_hover && (
              <FadeImage src={product.photo_hover.card} alt="" fill sizes={SIZES} className="object-cover opacity-0 group-hover:opacity-100 sm:group-hover:scale-[1.04]" />
            )}
            <span className="absolute top-1.5 left-1.5 flex flex-col items-start gap-1 sm:top-2 sm:left-2">
              {sale && <span className="rounded-lg bg-accent px-1.5 py-0.5 text-xs font-bold text-white sm:hidden">{sale}</span>}
              <ProductBadges badges={product.badges} />
            </span>
            {sale && (
              <span className="absolute right-2 bottom-2 hidden rounded-lg bg-accent px-1.5 py-0.5 text-xs font-bold text-white sm:block">{sale}</span>
            )}
          </div>
        </Link>
        <div className="pointer-events-none absolute inset-x-1.5 bottom-1.5 flex justify-end sm:hidden">
          <AddToCart product={product} variant="float" />
        </div>
      </div>
      <Link href={product.path} scroll={false} className="flex flex-1 flex-col gap-0.5 px-0.5 pt-2 sm:gap-1 sm:px-2 sm:pt-3">
        <Price price={product.price} oldPrice={product.old_price} size="card" from={product.type === "mix" ? { before: t("fromBefore"), after: t("fromAfter") } : undefined} />
        <h3 className="line-clamp-2 text-sm leading-snug sm:text-base">
          {product.name}
          {product.stems && <span className="text-muted"> · {t("pcs", { count: product.stems })}</span>}
        </h3>
      </Link>
      <div className="hidden px-1 pt-3 pb-1 sm:block">
        <AddToCart product={product} />
      </div>
    </article>
  );
}

/** The mixed bouquet without a photo of its own: the "Build a bouquet" sparkle from the catalogue menu. */
export function MixPlaceholder() {
  return (
    <span className="absolute inset-0 flex items-center justify-center bg-accent-soft">
      <SparklesIcon className="size-2/5 text-accent" strokeWidth={1.5} />
    </span>
  );
}
