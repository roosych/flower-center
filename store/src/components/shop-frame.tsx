"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { SearchArea } from "./search-area";

/**
 * The page between the catalog on the left and the cart on the right. The checkout has neither: the cart is
 * the page itself there, and nothing should lead away from finishing the order. A product's own page has no cart
 * column (as on the sample site): the product gets the width, the cart stays in the header.
 */
export function ShopFrame({ nav, cart, children }: { nav: React.ReactNode; cart: React.ReactNode; children: React.ReactNode }) {
  const segment = useSelectedLayoutSegment();

  if (segment === "checkout") {
    return (
      <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 pt-6 pb-16 sm:px-6">
        <SearchArea field={false}>{children}</SearchArea>
      </main>
    );
  }

  // A text page reads better without the cart beside it, like a product. The customer's page of an order puts its own
  // contents in the cart's place (OrderStatusView), so it takes the width of both.
  if (segment === "product" || segment === "info" || segment === "o") {
    return (
      <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-6 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10 xl:gap-12">
        <aside className="hidden lg:block">{nav}</aside>
        <main className={segment === "o" ? "min-w-0" : "min-w-0 xl:max-w-[920px]"}>
          <SearchArea field={false}>{children}</SearchArea>
        </main>
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-6 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[220px_minmax(0,1fr)_320px] xl:gap-12">
      <aside className="hidden lg:block">{nav}</aside>
      {/* The live search's field on a phone: not on the search page, which has its own. */}
      <main className="min-w-0">
        <SearchArea field={segment !== "search"}>{children}</SearchArea>
      </main>
      <aside className="hidden xl:block">{cart}</aside>
    </div>
  );
}
