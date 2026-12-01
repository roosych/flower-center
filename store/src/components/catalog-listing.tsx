import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getProducts } from "@/lib/api";
import type { CategoryLink } from "@/lib/types";
import { type Filters, filtersHref, SORTS } from "@/lib/filters";
import { CatalogFilters } from "./catalog-filters";
import { ManatSign } from "./price";
import { ProductCard } from "./product-card";
import { SortMenu } from "./sort-menu";

export type ListParams = Record<string, string | string[] | undefined>;

/**
 * A list of products: subcategories as chips, a "Filters" button that opens the panel (CatalogFilters) and the sort
 * always in sight beside it, the filters in force as chips with ×, the grid and pages. Filters live in the address, so a filtered list can be shared.
 */
export async function CatalogListing({
    locale,
    path,
    params,
    category,
    subcategories = [],
}: {
    locale: string;
    /** This list's own address, without the query. */
    path: string;
    params: ListParams;
    category?: string;
    subcategories?: CategoryLink[];
}) {
    const t = await getTranslations("catalog");
    const one = (key: string) =>
        typeof params[key] === "string" ? (params[key] as string) : undefined;
    const manats = (key: string) =>
        (one(key) ?? "").replace(/\D/g, "").slice(0, 6);
    const current: Filters = {
        sort: SORTS.find((s) => s === one("sort")) ?? "popular",
        sale: one("sale") === "1",
        colors: (one("color") ?? "").split(",").filter(Boolean),
        priceFrom: manats("price_from"),
        priceTo: manats("price_to"),
        q: (one("q") ?? "").trim().slice(0, 100) || undefined,
    };
    const page = Math.max(1, Number(one("page")) || 1);

    const list = await getProducts(locale, {
        category,
        sort: current.sort,
        q: current.q,
        sale: current.sale ? 1 : undefined,
        color: current.colors.join(",") || undefined,
        // The address has manats, the API qəpik.
        price_min: current.priceFrom
            ? Number(current.priceFrom) * 100
            : undefined,
        price_max: current.priceTo ? Number(current.priceTo) * 100 : undefined,
        page,
        per_page: 24,
    });

    const href = (change: Partial<Filters>) =>
        filtersHref(path, { ...current, ...change });
    const pageHref = (n: number) => {
        const base = href({});
        return n > 1
            ? `${base}${base.includes("?") ? "&" : "?"}page=${n}`
            : base;
    };

    // What is in force, each with the address without it.
    const chips: { label: React.ReactNode; href: string }[] = [
        ...(current.sale
            ? [{ label: t("sale"), href: href({ sale: false }) }]
            : []),
        ...(current.priceFrom || current.priceTo
            ? [
                  {
                      label: (
                          <>
                              {`${current.priceFrom || 0} – ${current.priceTo || "∞"}`}
                              <ManatSign />
                          </>
                      ),
                      href: href({ priceFrom: "", priceTo: "" }),
                  },
              ]
            : []),
        ...current.colors.map((code) => ({
            label: list.meta.colors.find((c) => c.code === code)?.name ?? code,
            href: href({ colors: current.colors.filter((c) => c !== code) }),
        })),
    ];

    return (
        <div className="flex flex-col gap-5">
            {subcategories.length > 0 && (
                // Only where the catalog on the left is hidden (phone, tablet): on a wide screen it already lists them.
                <div className="flex flex-wrap gap-2 lg:hidden">
                    {subcategories.map((sub) => (
                        <Link
                            key={sub.id}
                            href={sub.path}
                            className="rounded-full bg-surface px-4 py-2 text-sm font-bold hover:bg-chip-hover"
                        >
                            {sub.name}
                        </Link>
                    ))}
                </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
                <CatalogFilters
                    path={path}
                    current={current}
                    palette={list.meta.colors}
                    active={chips.length}
                />
                {/* On a phone the pills do not fit beside "Filters": a menu there. */}
                <div className="sm:hidden">
                    <SortMenu
                        label={t("showFirst")}
                        options={SORTS.map((s) => ({
                            key: s,
                            label: t(`sort.${s}`),
                            href: href({ sort: s }),
                            current: s === current.sort,
                        }))}
                    />
                </div>
                <nav
                    aria-label={t("showFirst")}
                    className="no-scrollbar hidden max-w-full gap-1 overflow-x-auto rounded-full bg-surface p-1 sm:flex"
                >
                    {SORTS.map((s) => (
                        <Link
                            key={s}
                            href={href({ sort: s })}
                            scroll={false}
                            aria-current={
                                s === current.sort ? "true" : undefined
                            }
                            className={`flex h-8 shrink-0 items-center rounded-full px-3.5 text-sm font-bold ${s === current.sort ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
                        >
                            {t(`sort.${s}`)}
                        </Link>
                    ))}
                </nav>
                <span className="ml-auto text-sm text-muted">
                    {t("found", { count: list.meta.total })}
                </span>
            </div>

            {chips.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    {chips.map((chip) => (
                        <Link
                            key={chip.href}
                            href={chip.href}
                            scroll={false}
                            className="flex h-10 items-center gap-1.5 rounded-full bg-ink pr-3 pl-4 text-sm font-bold text-white hover:bg-ink/85"
                        >
                            {chip.label}
                            <XIcon className="size-4 opacity-70" />
                        </Link>
                    ))}
                    {chips.length > 1 && (
                        <Link
                            href={href({ sale: false, colors: [], priceFrom: "", priceTo: "" })}
                            scroll={false}
                            className="px-2 text-sm font-bold text-muted hover:text-ink"
                        >
                            {t("reset")}
                        </Link>
                    )}
                </div>
            )}

            {list.data.length === 0 ? (
                <p className="rounded-[var(--radius-card)] bg-surface p-10 text-center text-muted">
                    {current.q ? t("searchEmpty") : t("empty")}
                </p>
            ) : (
                <div className="grid grid-cols-3 gap-x-2 gap-y-5 sm:gap-3 lg:grid-cols-4">
                    {list.data.map((product) => (
                        <ProductCard key={product.id} product={product} />
                    ))}
                </div>
            )}

            {list.meta.last_page > 1 && (
                <nav className="flex items-center justify-center gap-3 pt-4">
                    {page > 1 && (
                        <Link
                            href={pageHref(page - 1)}
                            className="flex items-center gap-1 rounded-full bg-surface px-4 py-2 text-sm font-bold hover:bg-chip-hover"
                        >
                            <ChevronLeftIcon className="size-4" />
                            {t("prev")}
                        </Link>
                    )}
                    <span className="text-sm text-muted">
                        {t("page", { page, last: list.meta.last_page })}
                    </span>
                    {page < list.meta.last_page && (
                        <Link
                            href={pageHref(page + 1)}
                            className="flex items-center gap-1 rounded-full bg-surface px-4 py-2 text-sm font-bold hover:bg-chip-hover"
                        >
                            {t("next")}
                            <ChevronRightIcon className="size-4" />
                        </Link>
                    )}
                </nav>
            )}
        </div>
    );
}
