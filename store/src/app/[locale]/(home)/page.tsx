import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PercentIcon } from "lucide-react";
import Image from "next/image";
import { CategoryTiles } from "@/components/category-tiles";
import { JsonLd } from "@/components/json-ld";
import { ProductRail } from "@/components/product-rail";
import { Stories } from "@/components/stories";
import { getCategories, getProducts, getSite, getStories } from "@/lib/api";
import { shareMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const site = await getSite(locale);

  const title = site.seo.home_title ?? site.shop.name;

  return {
    title: { absolute: title },
    alternates: { canonical: site.seo.alternates[locale], languages: { ...site.seo.alternates, "x-default": site.seo.alternates.az } },
    ...shareMetadata(site, locale, { title, description: site.seo.home_description, url: site.seo.alternates[locale] }),
  };
}

/**
 * The front page mirrors the catalog on the left (owner's choice 2026-11-26, as on the sample site): the stories,
 * on a phone or tablet the catalog as tiles (the menu on the left is not there), "Sale", then one row per top-level category in the menu's order — those with "show on home page" ticked in the
 * panel. A row holds the category's products with its subcategories'; an empty category has no row.
 */
export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");

  const [site, stories, categories, sale, popular] = await Promise.all([
    getSite(locale),
    getStories(locale),
    getCategories(locale),
    getProducts(locale, { sale: 1, per_page: 12 }),
    getProducts(locale, { sort: "popular", per_page: 12 }),
  ]);
  const onHome = categories.filter((c) => c.show_on_home);
  const rows = await Promise.all(onHome.map((c) => getProducts(locale, { category: c.slug, per_page: 12 })));

  return (
    <div className="flex flex-col gap-8 sm:gap-12">
      <JsonLd data={site.json_ld} />
      <h1 className="sr-only">{site.seo.home_title ?? site.shop.name}</h1>
      <Stories stories={stories} />
      <CategoryTiles locale={locale} categories={categories} sale={sale.data.length > 0} mix={site.mix?.path} />

      <ProductRail
        title={t("sale")}
        icon={<PercentIcon className="size-7 text-accent" />}
        href={`/${locale}/catalog?sale=1`}
        allLabel={t("all")}
        products={sale.data}
      />

      {onHome.map((category, i) => (
        <ProductRail
          key={category.id}
          title={category.name}
          icon={
            category.image ? (
              <Image src={category.image.thumb} alt="" width={36} height={36} className="size-9 rounded-full object-cover" />
            ) : undefined
          }
          href={category.path}
          allLabel={t("all")}
          products={rows[i].data}
        />
      ))}

      {onHome.length === 0 && <ProductRail title={t("popular")} href={`/${locale}/catalog`} allLabel={t("all")} products={popular.data} />}
    </div>
  );
}
