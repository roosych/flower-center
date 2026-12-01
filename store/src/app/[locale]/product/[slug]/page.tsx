import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { ProductAbout } from "@/components/product-about";
import { ProductDetails } from "@/components/product-details";
import { ProductServiceBlock } from "@/components/product-service-block";
import { ProductRail } from "@/components/product-rail";
import { ProductShareTags } from "@/components/product-share-tags";
import { getProduct, getSimilar, getSite } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/product/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const [product, site] = await Promise.all([getProduct(locale, slug), getSite(locale)]);
  return pageMetadata(product.seo, site, locale, { product: true });
}

/** The product's own page: opened by its address (search engines, a shared link, a reload). */
export default async function ProductPage({ params }: PageProps<"/[locale]/product/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const [product, similar, t, site] = await Promise.all([getProduct(locale, slug), getSimilar(locale, slug), getTranslations("product"), getSite(locale)]);

  return (
    <div className="flex flex-col gap-10">
      <JsonLd data={product.json_ld} />
      <ProductShareTags product={product} brand={site.shop.name} />
      <div className="flex flex-col gap-4">
        <Breadcrumbs crumbs={product.breadcrumbs} />
        <div className="rounded-[2rem] bg-surface p-5 sm:p-10">
          <ProductDetails product={product} service={<ProductServiceBlock locale={locale} type={product.type} />} />
        </div>
      </div>
      <ProductRail title={t("more")} products={similar} />
      <ProductAbout product={product} />
      {product.seo_text && <p className="max-w-3xl text-sm leading-relaxed whitespace-pre-line text-muted">{product.seo_text}</p>}
    </div>
  );
}
