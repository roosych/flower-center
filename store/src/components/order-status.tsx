"use client";

import { CheckIcon, Flower2Icon, MessageCircleIcon, PhoneIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { cn } from "@/lib/cn";
import type { CustomerOrder } from "@/lib/types";
import { MixCollage } from "./cart-line-photo";
import { useDayLabel } from "./checkout/time-dialog";

const STEPS = ["new", "confirmed", "ready", "delivered"] as const;
/** While the page is open it asks again now and then: the team moves the order on the board meanwhile. */
const REFRESH_MS = 60_000;

const bakuDate = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baku" }).format(new Date(iso));
const bakuTime = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Baku", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/**
 * The customer's page of an order (the link in "Order placed" and on the thank-you screen): where it is now, when and
 * where it goes, and what is in it. No prices: the customer paid them, and the page may be passed on to the recipient.
 */
export function OrderStatusView({ order, shop }: { order: CustomerOrder; shop: { phone: string | null; whatsapp: string | null; address: string | null } }) {
  const t = useTranslations("order");
  const tWays = useTranslations("checkout.ways");
  const dayLabel = useDayLabel();
  const router = useRouter();
  const pickup = order.fulfilment === "pickup";
  const open = order.status !== "delivered" && order.status !== "cancelled";

  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [open, router]);

  const when = `${dayLabel(order.delivery_date)}${order.slot ? `, ${order.slot.from}${order.slot.to ? `–${order.slot.to}` : ""}` : ""}`;
  const at = (iso: string) => t("deliveredAt", { date: dayLabel(bakuDate(iso)), time: bakuTime(iso) });
  const current = STEPS.indexOf(order.status as (typeof STEPS)[number]);
  const stepName = (step: (typeof STEPS)[number]) => t(`steps.${step === "delivered" && pickup ? "deliveredPickup" : step}`);
  const nowKey = (order.status === "ready" || order.status === "delivered") && pickup ? `${order.status}Pickup` : order.status;
  const whatsapp = shop.whatsapp ?? shop.phone;

  return (
    // Wide: the order's contents stand where the cart stands on other pages, and look like it.
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px] xl:grid-rows-[auto_1fr] xl:gap-x-12 xl:gap-y-4">
      <section className="flex flex-col gap-6 rounded-[var(--radius-card)] bg-surface p-5 sm:p-8">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">{t("title", { number: order.number })}</h1>
          <p className="text-sm text-muted">{t("placedAt", { date: at(order.placed_at) })}</p>
        </div>

        {order.status === "cancelled" ? (
          <div className="flex items-start gap-4 rounded-2xl bg-chip p-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface">
              <XIcon className="size-5 text-muted" />
            </span>
            <div>
              <p className="font-bold">{t("cancelled")}</p>
              <p className="text-sm text-muted">{t("cancelledText")}</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <ol className="grid grid-cols-4">
              {STEPS.map((step, i) => {
                const done = i < current || order.status === "delivered";
                const now = i === current && order.status !== "delivered";
                return (
                  <li key={step} className="relative flex flex-col items-center gap-2 text-center">
                    {/* The line to the previous step, coloured once that step is passed. */}
                    {i > 0 && <span aria-hidden className={cn("absolute top-4 right-1/2 left-[-50%] z-0 h-0.5 -translate-y-1/2", i <= current ? "bg-olive" : "bg-line")} />}
                    <span
                      className={cn(
                        "relative z-10 flex size-8 items-center justify-center rounded-full text-sm font-bold",
                        done ? "bg-olive text-white" : now ? "bg-primary text-primary-ink ring-4 ring-primary/20" : "bg-chip text-muted",
                      )}
                    >
                      {done ? <CheckIcon className="size-4" strokeWidth={3} /> : i + 1}
                    </span>
                    <span className={cn("text-xs sm:text-sm", done || now ? "font-bold" : "text-muted")} aria-current={now ? "step" : undefined}>
                      {stepName(step)}
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="rounded-2xl bg-olive-soft px-4 py-3 text-center font-bold">
              {t(`now.${nowKey}`)}
              {order.status === "delivered" && order.delivered_at && <span className="block text-sm font-normal text-muted">{at(order.delivered_at)}</span>}
            </p>
          </div>
        )}

        <dl className="flex flex-col gap-3 text-sm">
          <Row label={tWays(order.fulfilment)} value={when} />
          {order.recipient_name && <Row label={t("recipient")} value={order.recipient_name} />}
          {!pickup && (order.address || order.address_from_recipient) && <Row label={t("address")} value={order.address ?? t("fromRecipient")} />}
          {pickup && shop.address && <Row label={t("pickupAt")} value={shop.address} />}
          {order.payment.method && <Row label={t("payment")} value={order.payment.paid ? `${order.payment.method} · ${t("paid")}` : order.payment.method} />}
        </dl>

        {order.card_text && (
          <div className="flex flex-col gap-1 rounded-2xl bg-chip p-4 text-sm">
            <span className="text-muted">{t("card")}</span>
            <p className="whitespace-pre-line">{order.card_text}</p>
          </div>
        )}
      </section>

      <OrderContents order={order} />

      {(shop.phone || whatsapp) && (
        <section className="flex flex-col gap-3 rounded-[var(--radius-card)] bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-8 xl:col-start-1">
          <h2 className="font-bold">{t("questions")}</h2>
          <div className="flex gap-2">
            {shop.phone && (
              <a href={`tel:${shop.phone}`} className="press flex flex-1 items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-3 font-bold text-primary-ink hover:bg-primary-hover sm:flex-none">
                <PhoneIcon className="size-4" />
                {t("call")}
              </a>
            )}
            {whatsapp && (
              <a
                href={`https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(t("whatsappText", { number: order.number }))}`}
                target="_blank"
                rel="noopener"
                className="press flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#25d366] px-5 py-3 font-bold text-white hover:brightness-95 sm:flex-none"
              >
                <MessageCircleIcon className="size-4" />
                {t("whatsapp")}
              </a>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

/** What is in the order, as the cart shows it, with the florist's photo of the bouquet above once there is one. */
function OrderContents({ order }: { order: CustomerOrder }) {
  const t = useTranslations("order");
  const tCart = useTranslations("cart");
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <aside className="flex flex-col rounded-[var(--radius-card)] bg-surface p-5 xl:sticky xl:top-24 xl:col-start-2 xl:row-span-2 xl:row-start-1">
      <h2 className="font-display text-2xl font-bold">{t("items")}</h2>
      <p className="text-sm text-muted">{tCart("items", { count })}</p>

      {order.bouquet_photo && (
        // Fills the card's width (cropped to the box); a tap opens the whole of it.
        <figure className="mt-4 flex flex-col gap-2">
          <a href={order.bouquet_photo} target="_blank" rel="noopener" className="relative block h-72 overflow-hidden rounded-2xl bg-chip xl:h-80">
            <Image src={order.bouquet_photo} alt={t("photo")} fill loading="eager" sizes="(min-width: 1280px) 280px, 90vw" className="object-cover" />
          </a>
          <figcaption className="flex items-baseline justify-between gap-2 text-xs text-muted">
            {t("photoHint")}
            <a href={order.bouquet_photo} target="_blank" rel="noopener" className="shrink-0 font-bold text-primary hover:underline">
              {t("photoOpen")}
            </a>
          </figcaption>
        </figure>
      )}

      <ul className="mt-3 divide-y divide-line">
        {order.items.map((item, i) => (
          <li key={i} className="flex gap-3 py-3">
            <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-chip">
              {item.flower_photos?.length ? (
                <MixCollage photos={item.flower_photos} px={64} />
              ) : item.photo ? <Image src={item.photo} alt="" width={64} height={64} className="size-full object-cover" /> : <Flower2Icon className="size-6 text-muted" />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="line-clamp-2 text-sm leading-snug font-semibold">{item.name}</span>
              {item.details && <span className="text-xs text-muted">{item.details}</span>}
            </span>
            {item.quantity > 1 && <span className="shrink-0 self-end text-sm font-bold tabular-nums">× {item.quantity}</span>}
          </li>
        ))}
      </ul>
    </aside>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-bold">{value}</dd>
    </div>
  );
}
