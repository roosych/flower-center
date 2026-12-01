import type { Metadata } from "next";
import type { Seo, Site } from "./types";

/** Open Graph's spelling of the site's languages. */
const OG_LOCALE: Record<string, string> = { az: "az_AZ", ru: "ru_RU" };

/** Every share picture the API makes is this: 1200×630 JPEG (`App\Support\ShareImage`, the settings' `og`). */
const SHARE_IMAGE = { width: 1200, height: 630, type: "image/jpeg" } as const;

const DEFAULT_IMAGE = "/og-default.jpg";

type Share = {
  title: string;
  description?: string | null;
  url: string;
  image?: string | null;
  imageAlt?: string | null;
  /** A product page says `og:type` itself (`product`, which Next's metadata does not know): none here. */
  product?: boolean;
};

/**
 * What a link to the page shows when shared (WhatsApp, Telegram, Facebook, Instagram, X): the type, the site's
 * name, the language and the other one, the address, title, description and the picture with its size, type and
 * alt — the page's own, else the site's (Settings → SEO). The full set on every page: Next replaces a layout's
 * `openGraph` with the page's, it does not merge them.
 */
export function shareMetadata(site: Site, locale: string, share: Share): Pick<Metadata, "openGraph" | "twitter"> {
  const own = share.image ?? null;
  // Last: the round mark on a light background (`public/og-default.jpg`, no name on it; the shop sets its own picture
  // in Settings → SEO), resolved against the layout's metadataBase.
  const image = own ?? site.seo.og_image ?? DEFAULT_IMAGE;
  const images = [{ url: image, ...SHARE_IMAGE, alt: own ? (share.imageAlt ?? share.title) : site.shop.name }];
  const description = share.description ?? undefined;

  return {
    openGraph: {
      ...(share.product ? {} : { type: "website" as const }),
      siteName: site.shop.name,
      locale: OG_LOCALE[locale],
      alternateLocale: Object.keys(OG_LOCALE)
        .filter((code) => code !== locale)
        .map((code) => OG_LOCALE[code]),
      url: share.url,
      title: share.title,
      description,
      images,
    },
    twitter: { card: "summary_large_image", title: share.title, description, images: images.map(({ url, alt }) => ({ url, alt })) },
  };
}

/** A page's title, description, canonical address, languages and what it shows when shared, as the API gives them. */
export function pageMetadata(seo: Seo, site: Site, locale: string, options: { product?: boolean } = {}): Metadata {
  return {
    title: seo.title,
    description: seo.description ?? undefined,
    robots: seo.noindex ? { index: false, follow: true } : undefined,
    alternates: { canonical: seo.canonical_url, languages: { ...seo.alternates, "x-default": seo.alternates.az } },
    ...shareMetadata(site, locale, {
      title: seo.title,
      description: seo.description,
      url: seo.canonical_url,
      image: seo.og_image,
      imageAlt: seo.og_image_alt,
      product: options.product,
    }),
  };
}
