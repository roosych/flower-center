"use client";

import {
  LoaderCircleIcon,
  CheckIcon,
  ClockIcon,
  HouseIcon,
  MapPinIcon,
  MessageCircleIcon,
  PhoneIcon,
  ShoppingBasketIcon,
  StoreIcon,
  Trash2Icon,
  UserIcon,
  UserRoundSearchIcon,
} from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useLineName } from "@/components/cart-line-name";
import { cloneElement, isValidElement, useEffect, useId, useMemo, useRef, useState } from "react";
import { type OrderItem, type Placed, placeOrder, quoteOrder } from "@/lib/checkout";
import { cart, cartTotals, type CartLine, useCart, useCartReady } from "@/lib/cart";
import { cn } from "@/lib/cn";
import type { DeliveryZone, PaymentMethod, Quote } from "@/lib/types";
import { Money } from "../price";
import { CartLinesSkeleton, Skeleton } from "../skeletons";
import { PhoneInput } from "./phone-input";
import { ZoneSelect } from "./zone-select";
import { type ChosenTime, firstOpenTime, TimeDialog, useDayLabel } from "./time-dialog";
import { CartLinePhoto } from "@/components/cart-line-photo";
import { CartRowShell, useLineRemoval } from "@/components/cart-row-shell";
import { RemoveButton } from "@/components/cart-panel";

type Errors = Record<string, string[]>;
type Fulfilment = "delivery" | "pickup";

const CONTACT_KEY = "gl_checkout_contact";

function itemsOf(lines: CartLine[]): OrderItem[] {
  return lines.map((line) => ({
    product_id: line.productId,
    quantity: line.quantity,
    ...(line.choice ? { stems: line.choice.stems, stem_option_id: line.choice.stemOptionId, packaging_id: line.choice.packagingId } : {}),
    ...(line.mix
      ? {
          flowers: line.mix.flowers.map((f) => ({ product_id: f.productId, stem_option_id: f.stemOptionId, stems: f.stems })),
          packaging_id: line.mix.packagingId,
        }
      : {}),
  }));
}

/** Who ordered last time on this device: filled in again, saved only in this browser. */
function readContact(): { name: string; phone: string } {
  try {
    const saved = JSON.parse(window.localStorage.getItem(CONTACT_KEY) ?? "{}");

    return { name: typeof saved.name === "string" ? saved.name : "", phone: typeof saved.phone === "string" ? saved.phone : "" };
  } catch {
    return { name: "", phone: "" };
  }
}

function saveContact(contact: { name: string; phone: string }) {
  try {
    window.localStorage.setItem(CONTACT_KEY, JSON.stringify(contact));
  } catch {
    // A private window may refuse storage: nothing to remember then.
  }
}

/**
 * The checkout on one page, as on the sample site: on the left the delivery (way, time, zone and address or "ask
 * the recipient", contact, card, comment) and the order with −/+; on the right the payment, what the price is made
 * of (worked out by the API as it is filled in) and the total on the button.
 */
export function CheckoutForm({
  zones,
  methods,
  pickupAddress,
  after,
}: {
  zones: DeliveryZone[];
  methods: PaymentMethod[];
  pickupAddress: string | null;
  /** "Something else?" under the form, hidden once the order is placed. */
  after?: React.ReactNode;
}) {
  const t = useTranslations("checkout");
  const tCart = useTranslations("cart");
  const locale = useLocale();
  const lines = useCart();
  const ready = useCartReady();
  const dayLabel = useDayLabel();

  const [fulfilment, setFulfilment] = useState<Fulfilment>("delivery");
  const [zoneId, setZoneId] = useState<number | null>(zones.length === 1 ? zones[0].id : null);
  const [time, setTime] = useState<ChosenTime | null>(null);
  // The first open window has been looked for (found or not): the sum is not asked before, or it is asked twice.
  const [timeLooked, setTimeLooked] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [address, setAddress] = useState("");
  const [fromRecipient, setFromRecipient] = useState(false);
  const [recipient, setRecipient] = useState({ name: "", phone: "" });
  const [contact, setContact] = useState({ name: "", phone: "" });
  const [comment, setComment] = useState("");
  const [methodId, setMethodId] = useState<number | null>(methods[0]?.id ?? null);

  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteErrors, setQuoteErrors] = useState<Errors>({});
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced] = useState<PlacedSummary | null>(null);
  // A second click before the first answer must not place a second order: state is too late for that, a ref is not.
  const placingNow = useRef(false);

  const zone = fulfilment === "delivery" ? zoneId : null;
  const items = useMemo(() => itemsOf(lines), [lines]);
  const itemsKey = JSON.stringify(items);

  // The contact saved on this device comes back once the browser is read.
  useEffect(() => {
    const saved = readContact();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the browser after hydration
    setContact((current) => (current.name || current.phone ? current : saved));
  }, []);

  // Start with the first open window, as the sample does; again when the zone or the way changes it.
  const timeTouched = useRef(false);
  useEffect(() => {
    if (timeTouched.current) return;
    let live = true;
    firstOpenTime(locale, zone).then((first) => {
      if (!live) return;
      if (!timeTouched.current) setTime(first);
      setTimeLooked(true);
    });

    return () => {
      live = false;
    };
  }, [locale, zone]);

  // What it costs, from the API, as it is filled in; the last answer wins. Until the answer for what is on the
  // screen comes, the sum is old: the button shows a spinner instead of it and does not place the order.
  const asked = useRef(0);
  const quoteKey = JSON.stringify([itemsKey, fulfilment, zone, time?.date, time?.slot.id, locale]);
  const [quotedKey, setQuotedKey] = useState<string | null>(null);
  const quoting = ready && items.length > 0 && quotedKey !== quoteKey;
  useEffect(() => {
    if (!ready || !timeLooked || items.length === 0) return;
    const id = ++asked.current;
    const key = quoteKey;
    const timer = setTimeout(async () => {
      const result = await quoteOrder(locale, {
        fulfilment,
        delivery_zone_id: zone,
        delivery_date: time?.date ?? null,
        delivery_slot_id: time?.slot.id ?? null,
        items,
      });
      if (id !== asked.current) return;
      setQuotedKey(key);
      if (result.ok) {
        setQuote(result.data);
        setQuoteErrors({});
      } else {
        setQuoteErrors(result.errors);
      }
    }, 250);

    return () => clearTimeout(timer);
    // itemsKey stands for items: the same cart read again is not a change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, timeLooked, itemsKey, fulfilment, zone, time?.date, time?.slot.id, locale]);

  const allErrors = { ...quoteErrors, ...errors };
  const error = (key: string) => allErrors[key]?.[0];
  const clearError = (...keys: string[]) => {
    setMessage(null);
    setErrors((current) => {
      if (!keys.some((key) => key in current)) return current;
      const next = { ...current };
      keys.forEach((key) => delete next[key]);

      return next;
    });
  };

  async function submit() {
    if (placingNow.current || quoting) return;
    placingNow.current = true;
    const delivery = fulfilment === "delivery";
    // The API asks for the zone only after the other fields: say it with them.
    const missingZone: Errors = delivery && zone === null ? { delivery_zone_id: [t("chooseZone")] } : {};
    setPlacing(true);
    setMessage(null);
    saveContact(contact);
    const result = await placeOrder(locale, {
      fulfilment,
      delivery_zone_id: zone,
      delivery_date: time?.date ?? null,
      delivery_slot_id: time?.slot.id ?? null,
      items,
      customer: { name: contact.name.trim(), phone: contact.phone },
      recipient: delivery && fromRecipient ? { name: recipient.name.trim() || null, phone: recipient.phone || null } : { name: null, phone: null },
      address: delivery && !fromRecipient ? address.trim() || null : null,
      address_from_recipient: delivery && fromRecipient,
      // No card text field (decided 2026-11-27): wishes for the card go into the comment.
      card_text: null,
      comment: comment.trim() || null,
      payment_method_id: methodId,
      locale,
    });
    if (result.ok) {
      // Stays "placing" while the page goes: the button must not come back to life for a second order.
      if (result.data.payment_url) {
        window.location.href = result.data.payment_url;

        return;
      }
      setPlacing(false);
      const method = methods.find((m) => m.id === methodId);
      setPlaced({
        ...result.data,
        pickup: !delivery,
        when: time ? `${dayLabel(time.date)}, ${time.slot.from}–${time.slot.to}` : null,
        // The name says it ("Card on delivery"); the description is for choosing.
        payment: method?.name ?? null,
      });
      cart.clear();
      window.scrollTo({ top: 0 });

      return;
    }
    placingNow.current = false;
    setPlacing(false);
    setErrors({ ...missingZone, ...result.errors });
    setMessage(Object.keys(result.errors).length > 0 ? t("error") : result.message || t("error"));
  }

  if (placed) {
    return <PlacedOrder placed={placed} />;
  }

  if (ready && lines.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-[var(--radius-card)] bg-surface px-6 py-14 text-center">
        <span className="flex size-24 items-center justify-center rounded-full bg-accent-soft">
          <ShoppingBasketIcon className="size-10 text-accent" strokeWidth={1.5} />
        </span>
        <h1 className="font-display text-2xl font-bold">{t("emptyTitle")}</h1>
        <p className="text-muted">{t("emptyText")}</p>
        <Link href={`/${locale}/catalog`} className="press mt-2 rounded-2xl bg-primary px-6 py-3 font-bold text-primary-ink hover:bg-primary-hover">
          {t("toShop")}
        </Link>
      </div>
    );
  }

  const fallback = cartTotals(lines);
  const minLeft = quote?.min_order_left ?? 0;
  const total = quote?.total ?? fallback.total;
  const timeError = error("delivery_slot_id") ?? error("delivery_date");

  // The button with the total (or what is left to the minimum order): in the column on the right, on a phone pinned to the bottom.
  const place = (
    <>
        {minLeft > 0 ? (
          <span className="flex min-h-14 flex-1 items-center rounded-2xl bg-olive-soft px-4 py-2 text-sm leading-tight font-bold text-olive">
            {t.rich("minLeft", { sum: () => <Money value={minLeft} /> })}
          </span>
        ) : (
          <button
            type="button"
            disabled={!ready || placing || quoting || lines.length === 0}
            aria-busy={placing || quoting}
            onClick={submit}
            className="press flex h-14 flex-1 items-center justify-between gap-3 rounded-2xl bg-primary px-5 font-bold text-primary-ink select-none hover:bg-primary-hover disabled:cursor-default disabled:hover:bg-primary [&:disabled:not([aria-busy=true])]:opacity-60"
          >
            <span className="flex items-center gap-2">
              {placing && <LoaderCircleIcon className="size-5 animate-spin" />}
              {placing ? t("placing") : t("place")}
            </span>
            <span className="font-display text-xl">
              {(quoting || !ready) && !placing ? <LoaderCircleIcon aria-label={t("counting")} className="size-6 animate-spin" /> : <Money value={total} />}
            </span>
          </button>
        )}
        {minLeft > 0 && (
          <span className="font-display text-2xl font-bold">
            <Money value={total} />
          </span>
        )}
    </>
  );

  return (
    <div className="flex flex-col gap-10">
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-4">
          {/* Delivery */}
          <section className="flex flex-col gap-4 rounded-[var(--radius-card)] bg-surface p-5 sm:p-7">
            <h1 className="font-display text-[28px] leading-tight font-bold">{fulfilment === "pickup" ? t("pickupTitle") : t("delivery")}</h1>

            <div className="flex flex-wrap gap-2">
              {(["delivery", "pickup"] as const).map((way) => (
                <button
                  key={way}
                  type="button"
                  onClick={() => setFulfilment(way)}
                  className={cn(
                    "h-10 rounded-full px-4 text-sm font-bold transition-colors",
                    fulfilment === way ? "bg-ink text-surface" : "bg-chip hover:bg-chip-hover",
                  )}
                >
                  {t(`ways.${way}`)}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setTimeOpen(true)}
              className={cn(
                "flex w-fit items-center gap-3 rounded-2xl border-2 px-4 py-2 text-left transition-colors hover:bg-chip",
                timeError ? "border-accent" : "border-ink",
              )}
            >
              <ClockIcon className="size-5 shrink-0" />
              <span className="flex flex-col leading-tight">
                <span className="text-sm font-bold">{fulfilment === "pickup" ? t("whenPickup") : t("when")}</span>
                <span className={cn("text-sm", time ? "text-accent" : "text-muted")}>
                  {time ? `${dayLabel(time.date)}, ${time.slot.from}–${time.slot.to}` : t("chooseTime")}
                </span>
              </span>
            </button>
            {timeError && <p className="-mt-2 text-sm text-accent">{timeError}</p>}

            <div className="flex flex-col divide-y divide-line">
              {fulfilment === "delivery" ? (
                <>
                  <Row icon={MapPinIcon} label={t("zone")} error={error("delivery_zone_id")}>
                    <ZoneSelect
                      zones={zones}
                      value={zoneId}
                      invalid={!!error("delivery_zone_id")}
                      onChange={(next) => {
                        setZoneId(next);
                        clearError("delivery_zone_id");
                      }}
                    />
                  </Row>
                  {!fromRecipient && (
                    <Row icon={HouseIcon} label={t("address")} error={error("address")}>
                      <input
                        value={address}
                        onChange={(event) => {
                          setAddress(event.target.value);
                          clearError("address");
                        }}
                        maxLength={255}
                        autoComplete="street-address"
                        placeholder={t("addressPlaceholder")}
                        className="w-full bg-transparent text-base outline-none placeholder:text-muted/70"
                      />
                    </Row>
                  )}
                  <label className="flex cursor-pointer items-center gap-3 py-3">
                    <UserRoundSearchIcon className="size-5 shrink-0" />
                    <span className="flex flex-1 flex-col">
                      <span>{t("fromRecipient")}</span>
                      {fromRecipient && <span className="text-xs text-muted">{t("fromRecipientHint")}</span>}
                    </span>
                    <Switch
                      checked={fromRecipient}
                      onChange={(on) => {
                        setFromRecipient(on);
                        clearError("address", "recipient.phone");
                      }}
                    />
                  </label>
                  {fromRecipient && (
                    <>
                      <Row icon={UserIcon} label={t("recipientName")} error={error("recipient.name")}>
                        <input
                          value={recipient.name}
                          onChange={(event) => setRecipient((r) => ({ ...r, name: event.target.value }))}
                          maxLength={100}
                          autoComplete="off"
                          className="w-full bg-transparent text-base outline-none"
                        />
                      </Row>
                      <Row icon={PhoneIcon} label={t("recipientPhone")} error={error("recipient.phone")}>
                        {(id) => (
                          <PhoneInput
                            id={id}
                            autoComplete="off"
                            value={recipient.phone}
                            invalid={!!error("recipient.phone")}
                            onChange={(phone) => {
                              setRecipient((r) => ({ ...r, phone }));
                              clearError("recipient.phone");
                            }}
                          />
                        )}
                      </Row>
                    </>
                  )}
                </>
              ) : (
                <div className="flex items-start gap-3 py-3">
                  <StoreIcon className="mt-0.5 size-5 shrink-0" />
                  <span className="flex flex-col">
                    <span className="text-xs text-muted">{t("pickupAt")}</span>
                    <span>{pickupAddress ?? "—"}</span>
                    <span className="text-xs text-muted">{t("pickupHint")}</span>
                  </span>
                </div>
              )}

              <Row icon={UserIcon} label={t("name")} error={error("customer.name")}>
                <input
                  value={contact.name}
                  onChange={(event) => {
                    setContact((c) => ({ ...c, name: event.target.value }));
                    clearError("customer.name");
                  }}
                  maxLength={100}
                  autoComplete="name"
                  className="w-full bg-transparent text-base outline-none"
                />
              </Row>
              <Row icon={PhoneIcon} label={t("phone")} error={error("customer.phone")}>
                {(id) => (
                  <PhoneInput
                    id={id}
                    value={contact.phone}
                    invalid={!!error("customer.phone")}
                    onChange={(phone) => {
                      setContact((c) => ({ ...c, phone }));
                      clearError("customer.phone");
                    }}
                  />
                )}
              </Row>
            </div>
          </section>

          {/* The order */}
          <section className="flex flex-col gap-3 rounded-[var(--radius-card)] bg-surface p-5 sm:p-7">
            <div>
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-bold">{t("order")}</h2>
                {ready && lines.length > 0 && (
                  // The icon only (a round button); the words stay in the tooltip and for screen readers.
                  <button
                    type="button"
                    onClick={() => cart.clear()}
                    aria-label={t("clear")}
                    title={t("clear")}
                    className="-my-1 flex size-9 items-center justify-center rounded-full text-muted hover:bg-chip hover:text-ink"
                  >
                    <Trash2Icon className="size-5" />
                  </button>
                )}
              </div>
              {ready && <p className="text-sm text-muted">{tCart("items", { count: fallback.count })}</p>}
            </div>
            {!ready ? (
              <CartLinesSkeleton />
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {lines.map((line, index) => (
                  <OrderRow
                    key={line.key}
                    line={line}
                    priced={quote?.lines[index]?.product_id === line.productId ? quote.lines[index] : undefined}
                    problem={Object.entries(allErrors).find(([key]) => key.startsWith(`items.${index}.`))?.[1]?.[0]}
                  />
                ))}
              </ul>
            )}
            {error("items") && <p className="text-sm text-accent">{error("items")}</p>}
            <div className="border-t border-line">
              <NoteField icon={MessageCircleIcon} label={t("comment")} placeholder={t("commentPlaceholder")} value={comment} onChange={setComment} max={1000} error={error("comment")} />
            </div>
          </section>
        </div>

        {/* Payment and the total */}
        <aside className="flex flex-col gap-5 rounded-[var(--radius-card)] bg-surface p-5 sm:p-7 lg:sticky lg:top-24">
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-xl font-bold">{t("payment")}</h2>
            <div className="flex flex-col gap-2">
              {methods.map((method) => (
                <label
                  key={method.id}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 transition-colors",
                    methodId === method.id ? "border-ink" : "border-line hover:bg-chip",
                  )}
                >
                  <input type="radio" name="payment" className="sr-only" checked={methodId === method.id} onChange={() => setMethodId(method.id)} />
                  <span className="flex flex-1 flex-col">
                    <span className="font-bold">{method.name}</span>
                    {method.description && <span className="text-sm text-muted">{method.description}</span>}
                  </span>
                  {methodId === method.id && <CheckIcon className="size-5" />}
                </label>
              ))}
            </div>
            {error("payment_method_id") && <p className="text-sm text-accent">{error("payment_method_id")}</p>}
          </section>

          <section className="flex flex-col gap-2 border-t border-line pt-5">
            <h2 className="mb-1 font-display text-xl font-bold">{t("inPrice")}</h2>
            {!ready ? (
              <Skeleton className="h-16" />
            ) : (
              <>
                <SumRow label={t("items")}>
                  <Money value={quote?.items_total ?? fallback.total} />
                </SumRow>
                {fulfilment === "delivery" && quote?.zone && (
                  <SumRow label={t("deliveryPrice")}>
                    {quote.delivery_price === 0 && quote.delivery_full_price > 0 && (
                      <s className="mr-1.5 text-sm font-normal text-muted line-through">
                        <Money value={quote.delivery_full_price} />
                      </s>
                    )}
                    {quote.delivery_price === 0 ? <span className="text-accent">{t("free")}</span> : <Money value={quote.delivery_price} />}
                  </SumRow>
                )}
                {quote && quote.slot_price > 0 && (
                  <SumRow label={t("slotPrice")}>
                    <Money value={quote.slot_price} />
                  </SumRow>
                )}
                {fulfilment === "delivery" && quote?.free_delivery_left ? (
                  <p className="text-sm text-olive">{t.rich("freeLeft", { sum: () => <Money value={quote.free_delivery_left!} /> })}</p>
                ) : null}
              </>
            )}
          </section>

          {message && <p className="hidden rounded-2xl bg-accent-soft px-4 py-3 text-sm text-accent sm:block">{message}</p>}

          <div className="hidden items-center gap-3 sm:flex">{place}</div>
          <p className="-mt-2 text-xs text-muted">{t("consent")}</p>
        </aside>
      </div>

      {after}

      {/* A phone (as in the sample app): the total and the button always at hand while the form is filled in. */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:hidden">
        {message && <p className="rounded-2xl bg-accent-soft px-4 py-2 text-sm text-accent">{message}</p>}
        <div className="flex items-center gap-3">{place}</div>
      </div>

      <TimeDialog
        open={timeOpen}
        onOpenChange={setTimeOpen}
        zone={zone}
        pickup={fulfilment === "pickup"}
        value={time}
        onChange={(next) => {
          timeTouched.current = true;
          setTime(next);
          clearError("delivery_slot_id", "delivery_date");
        }}
      />
    </div>
  );
}

/** A line of the delivery card: icon, a small label above the field, an error below. */
function Row({
  icon: Icon,
  label,
  error,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  error?: string;
  children: React.ReactNode | ((id: string) => React.ReactNode);
}) {
  const id = useId();

  return (
    <div className="flex items-start gap-3 py-3">
      <Icon className={cn("mt-3 size-5 shrink-0", error && "text-accent")} />
      <div className="flex min-w-0 flex-1 flex-col">
        <label htmlFor={id} className={cn("text-xs", error ? "text-accent" : "text-muted")}>
          {label}
        </label>
        {typeof children === "function" ? children(id) : <IdFor id={id}>{children}</IdFor>}
        {error && <span className="mt-0.5 text-xs text-accent">{error}</span>}
      </div>
    </div>
  );
}

/** Gives the row's field the label's id. */
function IdFor({ id, children }: { id: string; children: React.ReactNode }) {
  return isValidElement<{ id?: string }>(children) ? cloneElement(children, { id }) : <>{children}</>;
}

/** A free text field, open from the start like the others: hiding it behind a click gained nothing. It grows with the text. */
function NoteField({
  icon: Icon,
  label,
  placeholder,
  value,
  onChange,
  max,
  error,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  error?: string;
}) {
  const id = useId();

  return (
    <div className="flex items-start gap-3 py-3">
      <Icon className="mt-3 size-5 shrink-0" />
      <div className="flex flex-1 flex-col">
        <label htmlFor={id} className={cn("text-xs", error ? "text-accent" : "text-muted")}>
          {label}
        </label>
        <textarea
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={max}
          rows={1}
          placeholder={placeholder}
          className="w-full resize-none bg-transparent text-base outline-none placeholder:text-muted/70 [field-sizing:content]"
        />
        {error && <span className="mt-0.5 text-xs text-accent">{error}</span>}
      </div>
    </div>
  );
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <span className="relative inline-flex">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="h-7 w-12 rounded-full bg-chip-hover transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ink" />
      <span className="absolute top-1 left-1 size-5 rounded-full bg-surface shadow transition-transform peer-checked:translate-x-5" />
    </span>
  );
}

function SumRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span>{label}</span>
      <span className="font-bold tabular-nums">{children}</span>
    </div>
  );
}

function OrderRow({ line, priced, problem }: { line: CartLine; priced?: Quote["lines"][number]; problem?: string }) {
  const t = useTranslations("cart");
  const nameOf = useLineName();
  const { leaving, remove } = useLineRemoval(line.key);
  const total = priced?.total ?? line.price * line.quantity;
  const before = priced ? priced.base_price * priced.quantity : (line.oldPrice ?? line.price) * line.quantity;
  const price = (
    <>
      {before > total && (
        <s className="mr-1.5 text-xs text-muted sm:mr-0 sm:block">
          <Money value={before} />
        </s>
      )}
      <span className={cn("font-bold", before > total && "text-accent")}>
        <Money value={total} />
      </span>
    </>
  );

  return (
    <CartRowShell leaving={leaving} className="flex flex-col gap-1 py-3">
      <div className="flex items-center gap-3 sm:gap-4">
        <div className="size-14 shrink-0 overflow-hidden rounded-2xl bg-chip sm:size-18">
          <CartLinePhoto line={line} px={72} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <Link href={line.path} className="line-clamp-2 leading-snug font-semibold break-words hover:underline">
            {nameOf(line)}
          </Link>
          {line.details && <span className="line-clamp-2 text-sm text-muted">{line.details}</span>}
          {/* A phone: the price under the name, so the name keeps room beside − N +. */}
          <span className="mt-0.5 sm:hidden">{price}</span>
        </div>
        <div className="ml-1 flex shrink-0 items-center gap-1 sm:ml-0">
          <button
            type="button"
            aria-label={t("minus")}
            onClick={() => (line.quantity > 1 ? cart.setQuantity(line.key, line.quantity - 1) : remove())}
            className="press flex size-8 items-center justify-center rounded-xl bg-chip text-lg hover:bg-chip-hover sm:size-9"
          >
            −
          </button>
          <span className="w-6 overflow-hidden text-center font-bold tabular-nums sm:w-7">
            <span key={line.quantity} className="inline-block motion-safe:animate-tick">{line.quantity}</span>
          </span>
          <button
            type="button"
            aria-label={t("plus")}
            onClick={() => cart.setQuantity(line.key, line.quantity + 1)}
            className="press flex size-8 items-center justify-center rounded-xl bg-chip text-lg hover:bg-chip-hover sm:size-9"
          >
            +
          </button>
        </div>
        <span className="hidden w-24 shrink-0 text-right leading-tight sm:block">{price}</span>
        <RemoveButton label={t("remove")} onClick={remove} className="m-0 -mr-1 self-center" />
      </div>
      {problem && <p className="pl-17 text-sm text-accent sm:pl-22">{problem}</p>}
    </CartRowShell>
  );
}

/** What the customer chose, kept for the thank-you screen: the cart is cleared by then. */
type PlacedSummary = Placed & { pickup: boolean; when: string | null; payment: string | null };

/**
 * The thank-you screen: the number, and what the customer may want to check before the call: when, and how and
 * how much to pay (not a bare "To pay": the order is placed, the sum matters only with how it is paid).
 */
function PlacedOrder({ placed }: { placed: PlacedSummary }) {
  const t = useTranslations("checkout");
  const locale = useLocale();

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-[var(--radius-card)] bg-surface px-6 py-14 text-center">
      <span className="flex size-24 items-center justify-center rounded-full bg-olive-soft">
        <CheckIcon className="size-11 text-olive" strokeWidth={2} />
      </span>
      <h1 className="font-display text-[28px] leading-tight font-bold">{t("placedTitle", { number: placed.number })}</h1>
      <p className="text-muted">{t("placedText")}</p>
      <dl className="flex w-full flex-col gap-3 rounded-2xl bg-chip p-4 text-left text-sm">
        {placed.when && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted">{placed.pickup ? t("whenPickup") : t("timeTitle")}</dt>
            <dd className="text-right font-bold">{placed.when}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <dt className="text-muted">{t("placedPayment")}</dt>
          <dd className="flex flex-col items-end text-right">
            <span className="font-bold">
              <Money value={placed.total} />
            </span>
            {placed.payment && <span className="text-muted">{placed.payment}</span>}
          </dd>
        </div>
      </dl>
      {/* The order's own page (the same link comes in the "Order placed" message); shopping on stays a quieter way out. */}
      <div className="mt-2 flex w-full flex-col gap-2 sm:w-auto">
        {placed.path && (
          <Link href={placed.path} className="press rounded-2xl bg-primary px-6 py-3 font-bold text-primary-ink hover:bg-primary-hover">
            {t("follow")}
          </Link>
        )}
        <Link
          href={`/${locale}`}
          className={placed.path ? "press rounded-2xl px-6 py-3 font-bold hover:bg-chip" : "press rounded-2xl bg-primary px-6 py-3 font-bold text-primary-ink hover:bg-primary-hover"}
        >
          {t("back")}
        </Link>
      </div>
    </div>
  );
}
