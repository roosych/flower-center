import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import type { ProductCard as Card } from "@/lib/types";
import { ProductCard } from "./product-card";
import { ProductCardCompact } from "./product-card-compact";
import { RailScroller } from "./rail-scroller";

/** A titled row of products that scrolls sideways, with "All →" to the full list. */
export function ProductRail({
  title,
  icon,
  href,
  allLabel,
  products,
  compact = false,
}: {
  title: string;
  icon?: React.ReactNode;
  href?: string;
  allLabel?: string;
  products: Card[];
  /** Sideways cards (photo beside the text), as under a product. */
  compact?: boolean;
}) {
  if (products.length === 0) return null;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className={`flex items-center gap-3 font-display leading-none font-bold tracking-tight ${compact ? "text-2xl" : "text-[28px]"}`}>
          {icon}
          {title}
        </h2>
        {href && (
          <Link href={href} className="flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold hover:bg-chip">
            {allLabel}
            <ChevronRightIcon className="size-4" />
          </Link>
        )}
      </div>
      <RailScroller>
        {products.map((product) => (
          <div key={product.id} className={compact ? "w-[85%] shrink-0 snap-start sm:w-[48%] lg:w-[32%]" : "w-[30%] shrink-0 snap-start sm:w-[31%] lg:w-[23.5%]"}>
            {compact ? <ProductCardCompact product={product} /> : <ProductCard product={product} />}
          </div>
        ))}
      </RailScroller>
    </section>
  );
}
