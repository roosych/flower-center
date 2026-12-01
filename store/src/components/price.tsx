import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";

/**
 * An amount with the manat sign drawn, not typed: few web fonts have ₼, and a borrowed one looks wrong.
 * "1 250" + ₼, sized and coloured with the text around it.
 */
export function Money({ value }: { value: number }) {
  return (
    <span className="whitespace-nowrap">
      {formatMoney(value).replace(/\u00a0₼$/, "")}
      <ManatSign />
    </span>
  );
}

export function ManatSign() {
  return (
    <svg viewBox="0 0 20 24" aria-label="₼" role="img" className="ml-[0.18em] inline-block h-[0.72em] w-[0.6em] align-baseline">
      <path d="M3 23V14a7 7 0 0 1 14 0v9M10 2v21" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Today's price large; the price before the sale beside it, struck out. `from` — the least it costs (the mixed
 * bouquet): "от 19 ₼" / "19 ₼-dan", the words around it given by the caller in the page's language.
 */
export function Price({
  price,
  oldPrice,
  size = "md",
  from,
}: {
  price: number;
  oldPrice: number | null;
  size?: "sm" | "md" | "lg" | "card";
  from?: { before: string; after: string };
}) {
  return (
    <span className={cn("flex flex-wrap items-baseline", size === "card" ? "gap-x-1.5 sm:gap-x-2" : "gap-x-2")}>
      {from?.before && <span className="text-sm font-semibold text-muted">{from.before}</span>}
      <span
        className={cn(
          "font-display font-bold tracking-tight",
          oldPrice ? "text-accent" : "text-ink",
          size === "lg" ? "text-4xl" : size === "sm" ? "text-[22px] leading-tight" : size === "card" ? "text-lg leading-tight sm:text-[26px]" : "text-[26px] leading-tight",
        )}
      >
        <Money value={price} />
        {from?.after}
      </span>
      {oldPrice !== null && oldPrice > price && (
        <s className={cn("text-muted", size === "lg" ? "text-lg" : size === "sm" ? "text-xs" : size === "card" ? "text-xs sm:text-sm" : "text-sm")}><Money value={oldPrice} /></s>
      )}
    </span>
  );
}
