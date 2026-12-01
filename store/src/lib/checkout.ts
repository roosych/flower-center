import type { DeliveryDay, DeliverySlot, Quote } from "./types";

/** The checkout's calls, from the browser through `/api/checkout/*` (see that route for why not server actions). */
export type Result<T> = { ok: true; data: T } | { ok: false; message: string; errors: Record<string, string[]> };

async function call<T>(op: string, body: Record<string, unknown>): Promise<Result<T>> {
  try {
    const response = await fetch(`/api/checkout/${op}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
    const json = await response.json().catch(() => ({}));
    if (response.ok) return { ok: true, data: json.data as T };

    return { ok: false, message: json.message ?? "", errors: response.status === 422 ? (json.errors ?? {}) : {} };
  } catch {
    return { ok: false, message: "", errors: {} };
  }
}

export type OrderItem = {
  product_id: number;
  quantity: number;
  stems?: number;
  stem_option_id?: number | null;
  packaging_id?: number | null;
  /** The mixed bouquet's flowers. */
  flowers?: { product_id: number; stem_option_id: number | null; stems: number }[];
};

export type QuoteRequest = {
  fulfilment: "delivery" | "pickup";
  delivery_zone_id: number | null;
  delivery_date: string | null;
  delivery_slot_id: number | null;
  items: OrderItem[];
};

export type PlaceRequest = QuoteRequest & {
  customer: { name: string; phone: string };
  recipient: { name: string | null; phone: string | null };
  address: string | null;
  address_from_recipient: boolean;
  card_text: string | null;
  comment: string | null;
  payment_method_id: number | null;
  locale: string;
};

/** `path`: the customer's page of the order on this site (`/{locale}/o/{token}`). */
export type Placed = { number: number; total: number; payment_status: string; payment_url: string | null; path: string };

export function quoteOrder(locale: string, request: QuoteRequest) {
  return call<Quote>("quote", { locale, request });
}

export function placeOrder(locale: string, request: PlaceRequest) {
  return call<Placed>("place", { locale, request });
}

/**
 * Days and windows asked again within a short while come from the answer already had: the page picks the first open
 * window on load, and opening "By time" asks for the same days and windows (and the strict mode of development
 * runs every effect twice). Short, so a window filled meanwhile shows soon; placing the order checks it anyway.
 */
const REMEMBER_MS = 20_000;
const remembered = new Map<string, { at: number; answer: Promise<Result<unknown>> }>();

function rememberedCall<T>(op: string, body: Record<string, unknown>): Promise<Result<T>> {
  const key = op + JSON.stringify(body);
  const kept = remembered.get(key);
  if (kept && Date.now() - kept.at < REMEMBER_MS) return kept.answer as Promise<Result<T>>;
  const answer = call<T>(op, body);
  remembered.set(key, { at: Date.now(), answer });
  // A failed answer is not kept: the next ask tries again.
  answer.then((result) => !result.ok && remembered.delete(key));

  return answer;
}

export function deliveryDays(locale: string, zone: number | null) {
  return rememberedCall<DeliveryDay[]>("days", { locale, zone });
}

export function deliverySlots(locale: string, date: string, zone: number | null) {
  return rememberedCall<{ date: string; closed: boolean; reason: string | null; slots: DeliverySlot[] }>("slots", { locale, date, zone });
}
