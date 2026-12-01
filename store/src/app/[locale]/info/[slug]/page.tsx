import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { DeliveryTerms } from "@/components/delivery-terms";
import { JsonLd } from "@/components/json-ld";
import { MarkdownText } from "@/components/markdown-text";
import { getPage, getPaymentMethods, getSite, getZones } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/info/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const [page, site] = await Promise.all([getPage(locale, slug), getSite(locale)]);

  return pageMetadata(page.seo, site, locale);
}

/** A text page written in the panel (delivery and payment, about the shop, the policies), linked in the footer. */
export default async function InfoPage({ params }: PageProps<"/[locale]/info/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const page = await getPage(locale, slug);
  const [zones, payments] = page.show_delivery ? await Promise.all([getZones(locale), getPaymentMethods(locale)]) : [[], []];

  return (
    <article className="flex flex-col gap-6 rounded-[var(--radius-card)] bg-surface p-5 sm:p-8">
      <JsonLd data={page.json_ld} />
      <Breadcrumbs crumbs={page.breadcrumbs} />
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{page.name}</h1>
      {page.body && <MarkdownText>{page.body}</MarkdownText>}
      {page.show_delivery && <DeliveryTerms zones={zones} payments={payments} />}
    </article>
  );
}
