import type { Metadata } from "next";
import { Nunito_Sans, Roboto_Condensed } from "next/font/google";
import { notFound } from "next/navigation";
import { type CSSProperties, Suspense } from "react";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { AnnouncementBar } from "@/components/announcement-bar";
import { CartPanel } from "@/components/cart-panel";
import { CatalogNav } from "@/components/catalog-nav";
import { CartBar } from "@/components/cart-bar";
import { CartSync } from "@/components/cart-sync";
import { ScrollTop } from "@/components/scroll-top";
import { SiteFooter } from "@/components/site-footer";
import { ShopFrame } from "@/components/shop-frame";
import { Analytics } from "@/components/analytics";
import { shareMetadata } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { routing } from "@/i18n/routing";
import { LiveSearchProvider } from "@/lib/live-search";
import { getCategories, getSite } from "@/lib/api";
import "../globals.css";

// latin-ext for Azerbaijani (ə, ğ, ş…), cyrillic for Russian.
const body = Nunito_Sans({
  subsets: ["latin", "latin-ext", "cyrillic"],
  variable: "--font-body",
});
// Bold and narrow for headings and prices, as on the sample site.
const heading = Roboto_Condensed({
  subsets: ["latin", "latin-ext", "cyrillic"],
  weight: ["700", "800"],
  variable: "--font-heading",
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/** Only az and ru: anything else in the first part of the address (`/nope.html`) is no route at all → `global-not-found`. */
export const dynamicParams = false;

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const site = await getSite(locale);
  const favicon = site.brand?.favicon;

  return {
    // The site's origin, not /az or /ru: relative addresses (the default share picture) are from the root.
    metadataBase: new URL(new URL(site.seo.alternates[locale] ?? "http://localhost:3000").origin),
    title: {
      default: site.seo.home_title ?? site.shop.name,
      template: site.seo.title_template,
    },
    description: site.seo.home_description ?? undefined,
    // For pages without their own (checkout, not found): the site as a whole.
    ...shareMetadata(site, locale, {
      title: site.seo.home_title ?? site.shop.name,
      description: site.seo.home_description,
      url: site.seo.alternates[locale],
    }),
    // Site verification for search engines and Meta (Settings → Analytics in the panel).
    verification: {
      google: site.tracking?.google_verification,
      yandex: site.tracking?.yandex_verification,
      other: {
        ...(site.tracking?.bing_verification ? { "msvalidate.01": site.tracking.bing_verification } : {}),
        ...(site.tracking?.meta_verification
          ? {
              "facebook-domain-verification": site.tracking.meta_verification,
            }
          : {}),
      },
    },
    // The icon uploaded in Settings → Brand, else the neutral one in public/.
    icons: {
      icon: [
        favicon ? { url: favicon.small, type: "image/png", sizes: "48x48" } : { url: "/favicon.ico", sizes: "48x48" },
        { url: favicon?.icon ?? "/icon.png", type: "image/png", sizes: "192x192" },
      ],
      apple: { url: favicon?.apple ?? "/apple-icon.png", sizes: "180x180" },
    },
  };
}

/**
 * Every page of the shop: the catalog on the left, the page in the middle, the cart always in view on the right
 * (narrower: in the header; on a phone a button at the bottom, CartBar; the checkout has neither, ShopFrame). A product opened from a
 * list shows over the page (`modal`).
 */
export default async function LocaleLayout({ children, modal, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const [site, categories] = await Promise.all([getSite(locale), getCategories(locale)]);

  return (
    <html
      lang={locale}
      className={`${body.variable} ${heading.variable} antialiased`}
      // The accent picked in the panel; hover and soft shades follow it in globals.css.
      style={site.brand ? ({ "--primary": site.brand.accent, "--primary-ink": site.brand.accent_ink } as CSSProperties) : undefined}
    >
      {/* Browser extensions (ColorZilla and the like) add attributes to <body> before React starts. */}
      <body className="flex min-h-screen flex-col font-sans" suppressHydrationWarning>
        <NextIntlClientProvider>
          {site.announcement && <AnnouncementBar announcement={site.announcement} />}
          <LiveSearchProvider>
            <SiteHeader site={site} />
            <ShopFrame
              nav={
                <Suspense>
                  <CatalogNav categories={categories} mix={site.mix?.path} />
                </Suspense>
              }
              cart={<CartPanel />}
            >
              {children}
            </ShopFrame>
          </LiveSearchProvider>
          <SiteFooter site={site} categories={categories} />
          <CartBar />
          <CartSync />
          <ScrollTop />
          {modal}
        </NextIntlClientProvider>
        <Analytics tracking={site.tracking} />
      </body>
    </html>
  );
}
