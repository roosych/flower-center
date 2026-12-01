import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { OrderStatusView } from "@/components/order-status";
import { getOrder, getSite } from "@/lib/api";

/** Not for search engines, nor for previews in a chat: the link is the customer's own. */
export async function generateMetadata({ params }: PageProps<"/[locale]/o/[token]">): Promise<Metadata> {
  const { locale, token } = await params;
  const [t, order] = await Promise.all([getTranslations({ locale, namespace: "order" }), getOrder(locale, token)]);

  return { title: t("title", { number: order.number }), robots: { index: false, follow: false } };
}

/**
 * The customer's page of an order, by its random key (the link in "Order placed" and on the thank-you screen).
 * Asked anew every time, never kept: it shows where the order is right now.
 */
export default async function OrderPage({ params }: PageProps<"/[locale]/o/[token]">) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const [order, site] = await Promise.all([getOrder(locale, token), getSite(locale)]);

  return <OrderStatusView order={order} shop={{ phone: site.shop.phone, whatsapp: site.shop.whatsapp, address: site.shop.address }} />;
}
