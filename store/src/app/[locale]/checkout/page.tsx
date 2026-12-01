import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { ProductRail } from "@/components/product-rail";
import { getAddons, getPaymentMethods, getSite, getZones } from "@/lib/api";

export async function generateMetadata({ params }: PageProps<"/[locale]/checkout">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "checkout" });

  return { title: t("title"), robots: { index: false } };
}

/**
 * The checkout, one page as on the sample site: delivery and the order on the left, payment and the total on the
 * right, add-ons below. Prices on it come from the API (`orders/quote`), the order is placed there too.
 */
export default async function CheckoutPage({ params }: PageProps<"/[locale]/checkout">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, site, zones, methods, addons] = await Promise.all([
    getTranslations("checkout"),
    getSite(locale),
    getZones(locale),
    getPaymentMethods(locale),
    getAddons(locale),
  ]);

  return (
    <CheckoutForm
      zones={zones}
      methods={methods}
      pickupAddress={site.shop.address}
      after={<ProductRail title={t("more")} products={addons} />}
    />
  );
}
