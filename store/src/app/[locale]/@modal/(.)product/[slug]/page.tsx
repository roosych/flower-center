import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProductAbout } from "@/components/product-about";
import { ProductDetails } from "@/components/product-details";
import { ProductServiceBlock } from "@/components/product-service-block";
import { ProductModalTitle } from "@/components/product-modal";
import { ProductRail } from "@/components/product-rail";
import { getProduct, getSimilar } from "@/lib/api";
import { cn } from "@/lib/cn";

/** A product opened from a list: the same as its page, over the list (top, "Anything else?", "About"). */
export default async function ProductOverlay({ params }: PageProps<"/[locale]/product/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const [product, related, t] = await Promise.all([getProduct(locale, slug), getSimilar(locale, slug), getTranslations("product")]);
  // The mixed bouquet: the window is the builder itself — no "You may also like" under it.
  const similar = product.mix ? [] : related;

  return (
    <>
      <ProductModalTitle>{product.name}</ProductModalTitle>
      <div className="rounded-b-[2rem] bg-surface p-3 pb-5 sm:rounded-[2rem] sm:p-10">
        <ProductDetails product={product} heading="h2" inWindow service={<ProductServiceBlock locale={locale} type={product.type} />} />
      </div>
      {/* Below the top only when there is something (an add-on often has neither): no empty grey strip. "About" closes
          the window like the top opens it, white to the edge; the cards alone keep a grey margin under them. */}
      {(similar.length > 0 || product.attributes.length > 0) && (
        <div className={cn("flex flex-col gap-6", product.attributes.length === 0 && "pb-6")}>
          {similar.length > 0 && (
            <div className="px-4 sm:px-8">
              <ProductRail title={t("more")} products={similar} compact />
            </div>
          )}
          <ProductAbout product={product} />
        </div>
      )}
    </>
  );
}
