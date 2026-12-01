import "server-only";
import { notFound, permanentRedirect } from "next/navigation";
import type { Category, CategoryNode, CustomerOrder, DeliveryZone, PaymentMethod, Product, ProductCard, ProductPage, Site, SitePage, Story } from "./types";

const API = process.env.API_URL ?? "http://localhost:8090";
/** Says to the API that the call is the site's own server (see STOREFRONT_KEY): its reads are not limited per address. */
export const SERVER_HEADERS: Record<string, string> = process.env.STOREFRONT_KEY ? { "X-Storefront-Key": process.env.STOREFRONT_KEY } : {};

/** How long a page keeps the catalog before asking the API again (the API caches it too). */
const REVALIDATE = 60;
/**
 * The site's settings (the bar on top, contacts) are asked for more often: a change in the panel shows
 * within seconds. Cheap: the API answers them from its cache.
 */
const REVALIDATE_SITE = 10;

type Query = Record<string, string | number | undefined | null>;

/**
 * GET /api/v1/store/{path}. A missing page is a 404 of the site; an old slug or one of the other language
 * comes back as 301 with `{redirect: {path}}`, and the site sends the visitor there for good.
 */
async function get<T>(path: string, locale: string, query: Query = {}, revalidate = REVALIDATE): Promise<T> {
  const params = new URLSearchParams({ locale });
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }

  const response = await fetch(`${API}/api/v1/store/${path}?${params}`, {
    headers: { Accept: "application/json", "Accept-Language": locale, ...SERVER_HEADERS },
    redirect: "manual",
    next: { revalidate },
  });

  if (response.status === 301) {
    const body = (await response.json()) as { redirect?: { path?: string } };
    if (body.redirect?.path) permanentRedirect(body.redirect.path);
  }
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`Store API ${path}: ${response.status}`);

  return (await response.json()) as T;
}

export async function getSite(locale: string) {
  return (await get<{ data: Site }>("site", locale, {}, REVALIDATE_SITE)).data;
}

export async function getCategories(locale: string) {
  return (await get<{ data: CategoryNode[] }>("categories", locale)).data;
}

export async function getCategory(locale: string, slug: string) {
  return (await get<{ data: Category }>(`categories/${encodeURIComponent(slug)}`, locale)).data;
}

export async function getProducts(locale: string, query: Query = {}) {
  return get<ProductPage>("products", locale, query);
}

export async function getProduct(locale: string, slug: string) {
  return (await get<{ data: Product }>(`products/${encodeURIComponent(slug)}`, locale)).data;
}

export async function getSimilar(locale: string, slug: string, limit = 10) {
  return (await get<{ data: ProductCard[] }>(`products/${encodeURIComponent(slug)}/similar`, locale, { limit })).data;
}

/** As often as the site's settings: a story the owner has just added shows within seconds. */
export async function getStories(locale: string) {
  return (await get<{ data: Story[] }>("stories", locale, {}, REVALIDATE_SITE)).data;
}

/** As often as the site's settings: the owner corrects a text and looks at it. */
export async function getPage(locale: string, slug: string) {
  return (await get<{ data: SitePage }>(`pages/${encodeURIComponent(slug)}`, locale, {}, REVALIDATE_SITE)).data;
}

export async function getAddons(locale: string) {
  return (await get<{ data: ProductCard[] }>("addons", locale)).data;
}

export async function getPaymentMethods(locale: string) {
  return (await get<{ data: PaymentMethod[] }>("payment-methods", locale)).data;
}

export async function getZones(locale: string) {
  // Without the shapes for the map: the checkout lists zones by name.
  return (await get<{ data: DeliveryZone[] }>("delivery/zones", locale)).data.map(
    ({ id, name, description, color, price, free_from, min_order }): DeliveryZone => ({ id, name, description, color, price, free_from, min_order }),
  );
}

/** The customer's page of an order: never kept, it shows where the order is right now. */
export async function getOrder(locale: string, token: string) {
  return (await get<{ data: CustomerOrder }>(`orders/${encodeURIComponent(token)}`, locale, {}, 0)).data;
}
