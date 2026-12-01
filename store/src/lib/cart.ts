"use client";

import { useSyncExternalStore } from "react";

/**
 * The cart lives in the visitor's browser (localStorage) until the order is placed. Prices here are only
 * for showing: the checkout sends products and choices, and the server prices them again.
 */
export type CartLine = {
  /** One line per product and choice: the same rose at another height is another line. */
  key: string;
  productId: number;
  /** The product page, with the language: /ru/product/roza-krasnaya. */
  path: string;
  name: string;
  photo: string | null;
  /** "25 шт · 50 см · Корейка" for a flower by the stem. */
  details: string | null;
  quantity: number;
  price: number;
  oldPrice: number | null;
  choice?: { stems: number; stemOptionId: number | null; packagingId: number | null };
  /** The mixed bouquet: its flowers, each at its height, and the wrapping. */
  mix?: MixChoice;
};

export type MixChoice = {
  /** `photo`: the flower's thumbnail for the line's collage (not sent with the order). */
  flowers: { productId: number; stemOptionId: number | null; stems: number; photo?: string | null }[];
  packagingId: number | null;
};

const STORAGE_KEY = "gl_cart";
const MAX_QUANTITY = 99;
const EMPTY: CartLine[] = [];

let lines: CartLine[] | null = null;
const listeners = new Set<() => void>();

function read(): CartLine[] {
  if (lines !== null) return lines;
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    lines = Array.isArray(saved) ? (saved as CartLine[]) : [];
  } catch {
    lines = [];
  }

  return lines;
}

function write(next: CartLine[]) {
  lines = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // A private window may refuse storage: the cart then lasts until the tab closes.
  }
  listeners.forEach((listener) => listener());
}

/** A product of the cart as the site shows it today, in the page's language (`/api/cart/lines`). */
type Fresh = {
  id: number;
  name: string;
  path: string;
  photo: string | null;
  heights: Record<string, string>;
  several_heights: boolean;
  packagings: Record<string, string>;
  /** The mixed bouquet: the names of the flowers it may hold and of their heights. */
  flowers?: Record<string, string>;
  flower_heights?: Record<string, string>;
  flower_photos?: Record<string, string | null>;
};

/** "Red rose 60 cm × 7, White chrysanthemum 70 cm × 4 · Kraft": the mixed bouquet as it is put together. */
export function mixDetails(
  mix: MixChoice,
  name: (productId: number) => string | undefined,
  height: (stemOptionId: number) => string | undefined,
  packaging: string | null | undefined,
): string {
  const flowers = mix.flowers
    .map((f) => [name(f.productId), f.stemOptionId !== null ? height(f.stemOptionId) : null].filter(Boolean).join(" ") + ` × ${f.stems}`)
    .join(", ");

  return [flowers, packaging].filter(Boolean).join(" · ");
}

/** "25 pcs · 60 cm · Kraft": the same as the product window puts in the cart (ProductDetails). */
function detailsOf(line: CartLine, fresh: Fresh, pcs: (count: number) => string): string | null {
  if (line.mix) {
    // A flower the bouquet no longer offers keeps the name it had: the whole line is not rewritten then.
    if (line.mix.flowers.some((f) => !fresh.flowers?.[f.productId])) return line.details;

    return mixDetails(
      line.mix,
      (id) => fresh.flowers?.[id],
      (id) => fresh.flower_heights?.[id],
      line.mix.packagingId !== null ? fresh.packagings[line.mix.packagingId] : null,
    );
  }
  if (!line.choice) return line.details;
  const { stems, stemOptionId, packagingId } = line.choice;

  return [
    pcs(stems),
    fresh.several_heights && stemOptionId !== null ? fresh.heights[stemOptionId] : null,
    packagingId !== null ? fresh.packagings[packagingId] : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * A line keeps what the page showed when it was added: the name, the address and the choice in that language, and
 * that photo. So once per page load and on every change of language (`CartSync`) the cart asks for its products as
 * they are now and rewrites the lines that differ: a cart filled on /ru reads in Azerbaijani on /az, a renamed
 * product or a replaced photo is picked up. A hidden or deleted product stays as it was (the order will say so);
 * a failure leaves the cart as it is.
 */
let synced: string | null = null;

export async function syncCart(locale: string, pcs: (count: number) => string) {
  if (synced === locale) return;
  synced = locale;
  const ids = [...new Set(read().map((l) => l.productId))];
  if (ids.length === 0) return;
  try {
    const response = await fetch(`/api/cart/lines?ids=${ids.slice(0, 50).join(",")}&locale=${locale}`);
    if (!response.ok) return;
    const { data } = (await response.json()) as { data: Fresh[] };
    const fresh = new Map(data.map((p) => [p.id, p]));
    const current = read();
    const next = current.map((l) => {
      const p = fresh.get(l.productId);
      if (!p) return l;
      // The mixed bouquet without a photo of its own shows its first flower's; its collage takes today's photos.
      const mix = l.mix && p.flower_photos
        ? { ...l.mix, flowers: l.mix.flowers.map((f) => (p.flower_photos![f.productId] !== undefined ? { ...f, photo: p.flower_photos![f.productId] } : f)) }
        : l.mix;
      const line = { ...l, name: p.name, path: p.path, photo: p.photo ?? (l.mix ? l.photo : null), details: detailsOf(l, p, pcs), mix };

      return (Object.keys(line) as (keyof CartLine)[]).some((k) => (k === "mix" ? JSON.stringify(line.mix) !== JSON.stringify(l.mix) : line[k] !== l[k])) ? line : l;
    });
    if (next.some((l, i) => l !== current[i])) write(next);
  } catch {
    synced = null; // Offline or the API is away: try again on the next page.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab changed the cart.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    lines = null;
    listener();
  };
  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function lineKey(productId: number, choice?: CartLine["choice"], mix?: MixChoice) {
  if (mix) {
    // The same flowers in another order are the same bouquet.
    const flowers = [...mix.flowers]
      .sort((a, b) => a.productId - b.productId || (a.stemOptionId ?? 0) - (b.stemOptionId ?? 0))
      .map((f) => `${f.productId}-${f.stemOptionId ?? ""}-${f.stems}`)
      .join(",");

    return `${productId}:mix:${flowers}:${mix.packagingId ?? ""}`;
  }

  return choice ? `${productId}:${choice.stems}:${choice.stemOptionId ?? ""}:${choice.packagingId ?? ""}` : String(productId);
}

/**
 * Something was put into the cart by the visitor (not the saved cart read on load, not another tab): the cart's
 * buttons jump to say so. A counter, so each addition replays the jump (used as a React key).
 */
let added = 0;
const addedListeners = new Set<() => void>();

function announceAdded() {
  added += 1;
  addedListeners.forEach((listener) => listener());
}

/** How many times something has been added on this page; 0 until the first. */
export function useCartAdded(): number {
  return useSyncExternalStore(
    (listener) => {
      addedListeners.add(listener);
      return () => addedListeners.delete(listener);
    },
    () => added,
    () => 0,
  );
}

export const cart = {
  add(line: Omit<CartLine, "key" | "quantity">, quantity = 1) {
    const key = lineKey(line.productId, line.choice, line.mix);
    const current = read();
    const found = current.find((l) => l.key === key);
    write(
      found
        ? current.map((l) => (l.key === key ? { ...l, ...line, quantity: Math.min(MAX_QUANTITY, l.quantity + quantity) } : l))
        : [...current, { ...line, key, quantity }],
    );
    announceAdded();
  },
  setQuantity(key: string, quantity: number) {
    const more = quantity > (read().find((l) => l.key === key)?.quantity ?? 0);
    write(
      quantity <= 0
        ? read().filter((l) => l.key !== key)
        : read().map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_QUANTITY, quantity) } : l)),
    );
    if (more) announceAdded();
  },
  clear() {
    write([]);
  },
};

const never = () => () => {};

/**
 * False on the server and in the first render, true once the browser has read the saved cart. Until then the cart
 * is unknown, not empty: show a placeholder, or a full cart blinks "empty" on every page load.
 */
export function useCartReady(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}

/** The cart's lines; empty on the server and in the first render, then the saved ones. */
export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function cartTotals(items: CartLine[]) {
  return items.reduce(
    (sum, l) => ({
      count: sum.count + l.quantity,
      total: sum.total + l.price * l.quantity,
      before: sum.before + (l.oldPrice ?? l.price) * l.quantity,
    }),
    { count: 0, total: 0, before: 0 },
  );
}
