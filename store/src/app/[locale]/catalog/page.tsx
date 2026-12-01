import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { CatalogListing } from "@/components/catalog-listing";
import { ListingSkeleton } from "@/components/skeletons";
import { getSite } from "@/lib/api";
import { shareMetadata } from "@/lib/seo";

export async function generateMetadata({
    params,
    searchParams,
}: PageProps<"/[locale]/catalog">): Promise<Metadata> {
    const [{ locale }, query] = await Promise.all([params, searchParams]);
    const [t, site] = await Promise.all([getTranslations({ locale, namespace: "catalog" }), getSite(locale)]);
    const sale = query.sale === "1";
    const title = sale ? t("saleTitle") : t("allTitle");
    const description = t(sale ? "saleDescription" : "allDescription", { shop: site.shop.name });
    const path = sale ? "/catalog?sale=1" : "/catalog";
    const url = `${site.seo.alternates[locale]}${path}`;

    return {
        title,
        description,
        alternates: {
            canonical: url,
            languages: { ...Object.fromEntries(Object.entries(site.seo.alternates).map(([code, home]) => [code, `${home}${path}`])), "x-default": `${site.seo.alternates.az}${path}` },
        },
        ...shareMetadata(site, locale, { title, description, url }),
    };
}

/** Everything on sale on the site (`?sale=1`: only with a discount). */
export default async function AllProductsPage({
    params,
    searchParams,
}: PageProps<"/[locale]/catalog">) {
    const [{ locale }, query] = await Promise.all([params, searchParams]);
    setRequestLocale(locale);
    const t = await getTranslations("catalog");

    return (
        <div className="flex flex-col gap-6">
            <h1 className="font-display text-4xl font-bold tracking-tight">
                {query.sale === "1" ? t("saleTitle") : t("allTitle")}
            </h1>
            {/* Keyed by the query: a new sort or filter shows the grey list instead of the old one. */}
            <Suspense
                key={JSON.stringify(query)}
                fallback={<ListingSkeleton />}
            >
                <CatalogListing
                    locale={locale}
                    path={`/${locale}/catalog`}
                    params={query}
                />
            </Suspense>
        </div>
    );
}
