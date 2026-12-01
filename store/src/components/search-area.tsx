"use client";

import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { useLiveSearch } from "@/lib/live-search";
import type { ProductPage } from "@/lib/types";
import { ProductCard } from "./product-card";
import { LiveSearchField } from "./search-box";
import { ProductCardSkeleton } from "./skeletons";

/** Shown live; the rest on the search page. Same as app/api/search/route.ts. */
const LIVE_LIMIT = 24;

type Found = { query: string; page: ProductPage } | { query: string; failed: true };

/**
 * The middle of a page with the live search: on a phone the field on top (`field`; the header has it on wider
 * screens), and while something is typed the products found in place of the page. The page stays underneath,
 * hidden, so clearing the field brings it back as it was (scroll, opened story, chosen tab).
 */
export function SearchArea({ field, children }: { field: boolean; children: React.ReactNode }) {
  const { query } = useLiveSearch();
  const q = query.trim();
  const active = q.length > 0;

  return (
    <>
      {field && <LiveSearchField className="mb-6 md:hidden" />}
      {active && <Results q={q} />}
      <div className={cn(active && "hidden")}>{children}</div>
    </>
  );
}

function Results({ q }: { q: string }) {
  const t = useTranslations("search");
  const tCatalog = useTranslations("catalog");
  const locale = useLocale();
  const [found, setFound] = useState<Found | null>(null);

  // Asked a moment after the last key, the earlier request dropped: only what is typed now counts.
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?${new URLSearchParams({ q, locale })}`, { signal: controller.signal });
        if (!response.ok) throw new Error(String(response.status));
        setFound({ query: q, page: (await response.json()) as ProductPage });
      } catch {
        if (!controller.signal.aborted) setFound({ query: q, failed: true });
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, locale]);

  // The first answer is still on its way: grey cards. Later the old results stay, dimmed, until the new ones come.
  if (!found) {
    return (
      <div className="grid grid-cols-3 gap-x-2 gap-y-5 sm:gap-3 lg:grid-cols-4">
        {Array.from({ length: 6 }, (_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    );
  }

  const stale = found.query !== q;
  if ("failed" in found) return <p className="rounded-[var(--radius-card)] bg-surface p-10 text-center text-muted">{tCatalog("searchEmpty")}</p>;
  const { data, meta } = found.page;

  return (
    <section aria-live="polite" className={cn("flex flex-col gap-4 transition-opacity", stale && "opacity-60")}>
      {meta.total > 0 && <h1 className="font-display text-2xl font-bold tracking-tight">{t("found", { count: meta.total })}</h1>}
      {data.length === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-surface p-10 text-center text-muted">{tCatalog("searchEmpty")}</p>
      ) : (
        <div className="grid grid-cols-3 gap-x-2 gap-y-5 sm:gap-3 lg:grid-cols-4">
          {data.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
      {meta.total > LIVE_LIMIT && (
        <Link
          href={`/${locale}/search?q=${encodeURIComponent(found.query)}`}
          className="flex items-center justify-center gap-1 self-center rounded-full bg-surface px-5 py-2.5 text-sm font-bold hover:bg-chip-hover"
        >
          {t("all", { count: meta.total })}
          <ChevronRightIcon className="size-4" />
        </Link>
      )}
    </section>
  );
}
