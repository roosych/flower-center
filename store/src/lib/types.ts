/** Shapes of /api/v1/store/* answers. Money is in qəpik (49,90 ₼ = 4990). */

export type Photo = { thumb: string; card: string; large?: string; alt?: string };

export type Badge = "sale" | "new" | "bestseller";

export type ProductCard = {
  id: number;
  type: "bouquet" | "constructor" | "mix" | "addon";
  name: string;
  slug: string;
  path: string;
  photo: Photo | null;
  photo_hover: Pick<Photo, "card"> | null;
  price: number;
  old_price: number | null;
  sale_percent: number | null;
  stems: number | null;
  /** A flower by the stem: the height and wrapping its page starts with (the tile's "+" adds that same line). */
  stem_option_id?: number | null;
  packaging_id?: number | null;
  badges: Badge[];
};

export type StemOption = { id: number; height: number; name: string; stem_price: number; is_default: boolean };
export type PackagingOption = { id: number; name: string; price: number; is_default: boolean; image: string | null };

export type MixFlower = {
  id: number;
  name: string;
  photo: Pick<Photo, "thumb" | "card"> | null;
  colors: { code: string; name: string; color: string | null }[];
  sale_percent: number | null;
  /** The heights on sale, each with its price per stem. */
  stem_options: StemOption[];
};

export type MixKit = {
  /** The stems of the whole bouquet. */
  stems: { min: number; max: number };
  /** How many different flowers at most; null — any. */
  kinds_max: number | null;
  flowers: MixFlower[];
  packagings: PackagingOption[];
};

export type Seo = {
  title: string;
  description: string | null;
  noindex: boolean;
  canonical_url: string;
  /** 1200×630 JPEG made for sharing. */
  og_image: string | null;
  og_image_alt?: string | null;
  alternates: Record<string, string>;
};

export type Crumb = { name: string; url: string };

export type Product = ProductCard & {
  /** Optional: an answer cached before it had it. */
  sku?: string | null;
  description: string | null;
  seo_text: string | null;
  photos: Required<Pick<Photo, "thumb" | "card" | "large">>[];
  category: { name: string; path: string } | null;
  /** "Often searched": its categories, occasions and picks on the site. */
  links?: { name: string; path: string }[];
  attributes: { code: string; name: string; type: string; values: { name: string }[] }[];
  colors: { code: string; name: string; color: string | null }[];
  constructor: {
    stems: { min: number; max: number; step: number; default: number; presets: number[] };
    stem_options: StemOption[];
    packagings: PackagingOption[];
    sale_percent: number | null;
  /** The mixed bouquet's page when this flower is in it: "Different flowers? Build a bouquet". */
    mix_path?: string | null;
  } | null;
  /** The mixed bouquet: put together from these flowers by the stem; optional for an answer cached before it had it. */
  mix?: MixKit | null;
  seo: Seo;
  breadcrumbs: Crumb[];
  json_ld: unknown;
};

export type CategoryLink = {
  id: number;
  name: string;
  slug: string;
  path: string;
  icon: string | null;
  image: (Photo & { alt: string }) | null;
};

export type CategoryNode = CategoryLink & { show_on_home: boolean; children: CategoryLink[] };

export type Category = CategoryLink & {
  description: string | null;
  seo_text: string | null;
  banner: { banner: string; banner_sm: string } | null;
  seo: Seo;
  breadcrumbs: Crumb[];
  json_ld: unknown;
  parent: CategoryLink | null;
  children: CategoryLink[];
};

/** A story on the home page; `version` changes with any edit (a story seen becomes new again). */
export type Story = {
  id: number;
  title: string;
  /** The first slide's photo cut for the tile, and its background for a tile without one. */
  cover: string | null;
  background: string | null;
  version: number;
  slides: {
    id: number;
    title: string | null;
    text: string | null;
    photo: string | null;
    background: string;
    text_color: string;
    button: { text: string; url: string } | null;
  }[];
};

export type PaletteColor = { code: string; name: string; hex: string | null };

export type ProductPage = {
  data: ProductCard[];
  meta: { current_page: number; last_page: number; per_page: number; total: number; colors: PaletteColor[] };
};

export type Site = {
  locale: string;
  locales: string[];
  shop: {
    name: string;
    phone: string | null;
    whatsapp: string | null;
    email: string | null;
    instagram: string | null;
    address: string | null;
    working_hours: string | null;
  };
  /** The logo uploaded in the panel (null: the icon and the shop's name); `favicon`: the uploaded icon's sizes (null: `public/`) and the accent colour with the text that reads on it. Optional: an older cached answer. */
  brand?: {
    logo: { url: string; width: number; height: number } | null;
    favicon?: { small: string; icon: string; apple: string } | null;
    accent: string;
    accent_ink: string;
  };
  /** The bar on top: its colour and the text colour that reads on it, both from the panel's settings. */
  announcement: { text: string; link: string | null; color: string; text_color: string } | null;
  /** Under the price of flowers (not add-ons): made by hand, may differ from the photo; null: none. `?`: a cached answer from before. */
  photo_note?: string | null;
  /** The text pages for the footer, in their order. Optional: an answer cached before it had them. */
  pages?: { name: string; path: string }[];
  /** The mixed bouquet's page ("Build a bouquet" in the catalog); null when there is none. Optional: an older cached answer. */
  mix?: { name: string; path: string } | null;
  /** Counters and verification codes set in the panel; only the ones set. Optional: an answer cached before it had them. */
  tracking?: Partial<
    Record<
      | "google_analytics"
      | "google_tag_manager"
      | "google_verification"
      | "yandex_metrika"
      | "yandex_verification"
      | "meta_pixel"
      | "meta_verification"
      | "bing_verification",
      string
    >
  >;
  seo: {
    title_template: string;
    home_title: string | null;
    home_description: string | null;
    og_image: string | null;
    alternates: Record<string, string>;
  };
  json_ld: unknown;
};

/** A way to pay at the checkout (cash to the courier for now). */
export type PaymentMethod = { id: number; gateway: string; is_online: boolean; name: string; description: string | null };

/** A delivery zone: the customer picks one, a manager calls back for the exact address. Money in qəpik. */
export type DeliveryZone = {
  id: number;
  name: string;
  description: string | null;
  color: string;
  price: number;
  free_from: number | null;
  min_order: number | null;
};

export type DeliveryDay = { date: string; closed: boolean; available: boolean };

export type DeliverySlot = {
  id: number;
  from: string;
  to: string;
  price: number;
  available: boolean;
  /** Why it is closed: `closed`, `too_late`, `full`. */
  reason: string | null;
};

/** What the cart costs as the checkout is filled in, worked out by the API. */
export type Quote = {
  lines: { product_id: number; name: string; quantity: number; base_price: number; sale_percent: number | null; unit_price: number; total: number }[];
  items_total: number;
  delivery_price: number;
  /** The zone's price, shown struck out when delivery comes free. */
  delivery_full_price: number;
  slot_price: number;
  total: number;
  zone: { id: number; name: string; free_from: number | null; min_order: number | null } | null;
  min_order_left: number;
  free_delivery_left: number | null;
};

/** A text page of the site (`/{locale}/info/{slug}`): Markdown, and whether the delivery zones and payment go under it. */
export type SitePage = {
  id: number;
  name: string;
  slug: string;
  path: string;
  body: string | null;
  show_delivery: boolean;
  updated_at: string;
  seo: Seo;
  breadcrumbs: Crumb[];
  json_ld: Record<string, unknown>;
};

/** The customer's page of an order (`/{locale}/o/{token}`): where it is now, without prices or phones. */
export type OrderStatus = "new" | "confirmed" | "ready" | "delivered" | "cancelled";

export type CustomerOrder = {
  number: number;
  status: OrderStatus;
  fulfilment: "delivery" | "pickup";
  placed_at: string;
  delivery_date: string;
  slot: { from: string; to: string | null } | null;
  delivered_at: string | null;
  recipient_name: string | null;
  address: string | null;
  address_from_recipient: boolean;
  card_text: string | null;
  /** The made bouquet, photographed before it left (from the florist); null until there is one. */
  bouquet_photo: string | null;
  /** `flower_photos`: a mixed bouquet's flowers (up to 4) — the line is their collage; empty for any other line. */
  items: { name: string | null; details: string | null; quantity: number; photo: string | null; flower_photos?: string[] }[];
  payment: { method: string | null; paid: boolean };
};
