import type { Metadata } from "next";
import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Suspense } from "react";
import { CatalogListing } from "@/components/catalog-listing";
import { ListingSkeleton } from "@/components/skeletons";
import { JsonLd } from "@/components/json-ld";
import { getCategory, getSite } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({
    params,
}: PageProps<"/[locale]/catalog/[slug]">): Promise<Metadata> {
    const { locale, slug } = await params;
    const [category, site] = await Promise.all([getCategory(locale, slug), getSite(locale)]);
    return pageMetadata(category.seo, site, locale);
}

/** A category: its banner or title, subcategories, its products with filters, then its text for search engines. */
export default async function CategoryPage({
    params,
    searchParams,
}: PageProps<"/[locale]/catalog/[slug]">) {
    const [{ locale, slug }, query] = await Promise.all([params, searchParams]);
    setRequestLocale(locale);
    const category = await getCategory(locale, slug);

    return (
        <div className="flex flex-col gap-6">
            <JsonLd data={category.json_ld} />
            <Breadcrumbs crumbs={category.breadcrumbs} />
            {category.banner ? (
                <div className="relative overflow-hidden rounded-[var(--radius-card)]">
                    <picture>
                        <source
                            media="(min-width: 768px)"
                            srcSet={category.banner.banner}
                        />
                        <Image
                            src={category.banner.banner_sm}
                            alt=""
                            width={1920}
                            height={640}
                            className="h-48 w-full object-cover sm:h-60"
                            priority
                        />
                    </picture>
                    <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/55 to-transparent p-6 text-white">
                        <h1 className="font-display text-4xl font-bold tracking-tight">
                            {category.name}
                        </h1>
                        {category.description && (
                            <p className="mt-1 max-w-xl text-white/90">
                                {category.description}
                            </p>
                        )}
                    </div>
                </div>
            ) : (
                <div>
                    <h1 className="font-display text-4xl font-bold tracking-tight">
                        {category.name}
                    </h1>
                    {category.description && (
                        <p className="mt-2 max-w-2xl text-muted">
                            {category.description}
                        </p>
                    )}
                </div>
            )}
            {/* Keyed by the query: a new sort or filter shows the grey list instead of the old one. */}
            <Suspense
                key={JSON.stringify(query)}
                fallback={<ListingSkeleton />}
            >
                <CatalogListing
                    locale={locale}
                    path={`/${locale}/catalog/${category.slug}`}
                    params={query}
                    category={category.slug}
                    subcategories={category.children}
                />
            </Suspense>
            {category.seo_text && (
                <p className="max-w-3xl text-sm leading-relaxed whitespace-pre-line text-muted">
                    {category.seo_text}
                </p>
            )}
        </div>
    );
}
