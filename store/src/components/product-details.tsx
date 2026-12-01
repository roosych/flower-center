"use client";

import { MinusIcon, PlusIcon, ShoppingBasketIcon } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { cart, lineKey, useCart } from "@/lib/cart";
import { cn } from "@/lib/cn";
import { stemPrice } from "@/lib/money";
import type { Product } from "@/lib/types";
import { MixBuilder } from "./mix-builder";
import { Money, Price } from "./price";
import { ProductBadges } from "./product-badges";
import { ProductDescription } from "./product-description";
import { ProductGallery } from "./product-gallery";
import { QuantityStepper } from "./quantity-stepper";

/**
 * The top of a product, as on the sample site: a compact photo with thumbnails on the left; on the right the name,
 * the choices of a flower by the stem (height, how many, wrapping) with the price worked out as they change, and
 * "Add" — once in the cart, − how many + and "Place the order"; under them the description (a long one folded).
 * The characteristics are below, in ProductAbout.
 */
export function ProductDetails({ product, heading = "h1", service, inWindow = false }: { product: Product; heading?: "h1" | "h2"; service?: React.ReactNode; inWindow?: boolean }) {
  // The mixed bouquet is put together from flowers: its own builder.
  if (product.mix) return <MixBuilder product={product} kit={product.mix} heading={heading} service={service} inWindow={inWindow} />;

  return <OneProduct product={product} heading={heading} service={service} inWindow={inWindow} />;
}

/** `service`: delivery, payment and contacts under the price (ProductService, made by the page); `inWindow`: shown over a list. */
function OneProduct({ product, heading, service, inWindow }: { product: Product; heading: "h1" | "h2"; service?: React.ReactNode; inWindow: boolean }) {
  const t = useTranslations("product");
  const locale = useLocale();
  const Heading = heading;
  const kit = product.constructor;

  const [stems, setStems] = useState(kit?.stems.default ?? product.stems ?? 1);
  const [heightId, setHeightId] = useState(kit?.stem_options.find((o) => o.is_default)?.id ?? kit?.stem_options[0]?.id ?? null);
  const [packagingId, setPackagingId] = useState(kit?.packagings.find((p) => p.is_default)?.id ?? kit?.packagings[0]?.id ?? null);

  const height = kit?.stem_options.find((o) => o.id === heightId) ?? null;
  const packaging = kit?.packagings.find((p) => p.id === packagingId) ?? null;
  const priced = kit
    ? stemPrice(stems, height?.stem_price ?? 0, packaging?.price ?? 0, kit.sale_percent)
    : { base: product.old_price ?? product.price, price: product.price };
  const oldPrice = priced.base > priced.price ? priced.base : null;

  const choice = kit ? { stems, stemOptionId: heightId, packagingId } : undefined;
  const key = lineKey(product.id, choice);
  const inCart = useCart().find((l) => l.key === key)?.quantity ?? 0;
  const details = kit
    ? [t("pcs", { count: stems }), kit.stem_options.length > 1 ? height?.name : null, packaging?.name].filter(Boolean).join(" · ")
    : null;

  const add = () =>
    cart.add({
      productId: product.id,
      path: product.path,
      name: product.name,
      photo: product.photos[0]?.thumb ?? product.photo?.thumb ?? null,
      details,
      price: priced.price,
      oldPrice,
      choice,
    });

  return (
    <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)] md:gap-12">
      <ProductGallery
        photos={product.photos}
        name={product.name}
        badge={product.sale_percent && <span className="block rounded-lg bg-accent px-2 py-0.5 text-sm font-bold text-white">−{product.sale_percent}%</span>}
      />

      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <ProductBadges badges={product.badges} />
          <Heading className="font-display text-[32px] leading-[1.05] font-bold tracking-tight">{product.name}</Heading>
          {product.colors.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {product.colors.map((c) => (
                <span key={c.code} className="flex items-center gap-1.5 rounded-full bg-chip px-2.5 py-1 text-xs font-semibold">
                  <Swatch color={c.color} />
                  {c.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {kit && (
          <div className="flex flex-col gap-4">
            {kit.stem_options.length > 1 && (
              <Choice label={t("height")}>
                {kit.stem_options.map((o) => (
                  <Pill key={o.id} active={o.id === heightId} onClick={() => setHeightId(o.id)} hint={<Money value={o.stem_price} />}>
                    {o.name}
                  </Pill>
                ))}
              </Choice>
            )}
            <Choice label={t("stems")}>
              {kit.stems.presets.map((n) => (
                <Pill key={n} active={n === stems} onClick={() => setStems(n)}>
                  {n}
                </Pill>
              ))}
              {kit.stems.min !== kit.stems.max && (
                <Stepper value={stems} min={kit.stems.min} max={kit.stems.max} step={kit.stems.step} onChange={setStems} labels={{ less: t("fewer"), more: t("moreStems") }} />
              )}
            </Choice>
            {kit.mix_path && (
              <Link href={kit.mix_path} className="w-fit text-sm font-semibold text-muted hover:text-ink">
                {t("mixHint")} <span className="text-primary underline-offset-4 hover:underline">{t("mixLink")} →</span>
              </Link>
            )}
            {kit.packagings.length > 1 && (
              <Choice label={t("packaging")}>
                {kit.packagings.map((p) => (
                  <Pill key={p.id} active={p.id === packagingId} onClick={() => setPackagingId(p.id)} hint={p.price > 0 ? <>+<Money value={p.price} /></> : t("free")}>
                    {p.name}
                  </Pill>
                ))}
              </Choice>
            )}
          </div>
        )}

        {/* On a phone the price and the button are in the bar pinned to the bottom (below). */}
        <div className="hidden flex-wrap items-center gap-x-6 gap-y-3 sm:flex">
          <Price price={priced.price} oldPrice={oldPrice} size="lg" />
          {inCart > 0 ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-40">
                <QuantityStepper lineKey={key} quantity={inCart} />
              </div>
              <Link
                href={`/${locale}/checkout`}
                className="press flex h-11 items-center gap-2 rounded-2xl bg-primary px-6 font-bold text-primary-ink hover:bg-primary-hover"
              >
                <ShoppingBasketIcon className="size-4" />
                {t("checkout")}
              </Link>
            </div>
          ) : (
            <button type="button" onClick={add} className="press flex h-12 min-w-40 items-center justify-center rounded-2xl bg-primary px-8 font-bold text-primary-ink hover:bg-primary-hover">
              {t("add")}
            </button>
          )}
        </div>

        {service}

        {/* `?.`: a page cached from an API without the field (a minute after it was added) must not break. */}
        {(product.links?.length ?? 0) > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-bold">{t("oftenSearched")}</span>
            <div className="flex flex-wrap gap-2">
              {product.links!.map((link) => (
                <Link key={link.path} href={link.path} className="rounded-full bg-chip px-3.5 py-1.5 text-sm font-semibold hover:bg-chip-hover">
                  {link.name}
                </Link>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* Its own row across the card: in the right column it made that column far taller than the photos, leaving them over a gap. */}
      {product.description && <ProductDescription text={product.description} inWindow={inWindow} className="md:col-span-2 md:-mt-4" />}

      {/* A phone (as in the sample app): the price and the button always at hand, however far down the visitor reads. */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:hidden">
        <Price price={priced.price} oldPrice={oldPrice} />
        {inCart > 0 ? (
          <div className="flex items-center gap-2">
            <div className="w-32">
              <QuantityStepper lineKey={key} quantity={inCart} />
            </div>
            <Link
              href={`/${locale}/checkout`}
              aria-label={t("checkout")}
              className="press flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-ink hover:bg-primary-hover"
            >
              <ShoppingBasketIcon className="size-5" />
            </Link>
          </div>
        ) : (
          <button type="button" onClick={add} className="press flex h-12 min-w-40 items-center justify-center rounded-2xl bg-primary px-6 font-bold text-primary-ink hover:bg-primary-hover">
            {t("add")}
          </button>
        )}
      </div>
    </div>
  );
}

function Choice({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-bold">{label}</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/** A choice as a pill, as on the sample site's delivery options; `hint` under the name (price per stem, +12 ₼). */
function Pill({ active, onClick, hint, children }: { active: boolean; onClick: () => void; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex min-h-11 min-w-14 flex-col items-center justify-center rounded-2xl border-2 px-4 py-1.5 text-sm leading-tight font-bold",
        active ? "border-ink bg-surface" : "border-transparent bg-chip hover:bg-chip-hover",
      )}
    >
      {children}
      {hint && <span className="mt-0.5 text-[13px] font-semibold text-muted">{hint}</span>}
    </button>
  );
}

function Stepper({
  value,
  min,
  max,
  step,
  onChange,
  labels,
}: {
  value: number;
  min: number;
  max: number | null;
  step: number;
  onChange: (value: number) => void;
  labels: { less: string; more: string };
}) {
  const clamp = (n: number) => Math.max(min, max ? Math.min(max, n) : n);

  return (
    <span className="flex items-center gap-1 rounded-2xl bg-chip p-1">
      <button type="button" aria-label={labels.less} onClick={() => onChange(clamp(value - step))} className="flex size-9 items-center justify-center rounded-xl hover:bg-surface">
        <MinusIcon className="size-4" />
      </button>
      <input
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value.replace(/\D/g, ""));
          if (n) onChange(clamp(n));
        }}
        className="w-12 bg-transparent text-center font-bold tabular-nums outline-none"
      />
      <button type="button" aria-label={labels.more} onClick={() => onChange(clamp(value + step))} className="flex size-9 items-center justify-center rounded-xl hover:bg-surface">
        <PlusIcon className="size-4" />
      </button>
    </span>
  );
}

function Swatch({ color }: { color: string | null }) {
  return (
    <span
      className="size-3.5 rounded-full border border-black/10"
      style={{ background: color ?? "conic-gradient(#e86b6b, #f2c94c, #7bc67b, #6ba3e8, #c58be8, #e86b6b)" }}
    />
  );
}
