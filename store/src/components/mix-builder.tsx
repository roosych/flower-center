"use client";

import { MinusIcon, PlusIcon, ShoppingBasketIcon, XIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { cart, lineKey, type MixChoice, mixDetails, useCart } from "@/lib/cart";
import { cn } from "@/lib/cn";
import { mixPrice } from "@/lib/money";
import type { MixFlower, MixKit, Product } from "@/lib/types";
import { Money, Price } from "./price";
import { ProductDescription } from "./product-description";
import { QuantityStepper } from "./quantity-stepper";

type Row = { flowerId: number; stemOptionId: number | null; stems: number };

/**
 * The mixed bouquet (owner's choice 2026-11-28): the flowers by the stem on the left, each at its height with
 * − N +, a colour filter above them; on the right "Your bouquet" — what is chosen, how many stems in all (the
 * minimum, the maximum, a hint that an odd number is the custom), the wrapping, the price and "Add". One height per
 * flower here; the cart line is the whole bouquet. Prices as the server's (`mixPrice`), the order is priced there.
 */
/** `service`: delivery, payment and contacts (ProductService), under the button in "Your bouquet" — where the visitor decides. */
export function MixBuilder({ product, kit, heading = "h1", service, inWindow = false }: { product: Product; kit: MixKit; heading?: "h1" | "h2"; service?: React.ReactNode; inWindow?: boolean }) {
  const t = useTranslations("mix");
  const tp = useTranslations("product");
  const locale = useLocale();
  const Heading = heading;

  const [rows, setRows] = useState<Row[]>([]);
  const [heights, setHeights] = useState<Record<number, number | null>>({});
  const [packagingId, setPackagingId] = useState(kit.packagings.find((p) => p.is_default)?.id ?? kit.packagings[0]?.id ?? null);
  const [color, setColor] = useState<string | null>(null);

  const byId = useMemo(() => new Map(kit.flowers.map((f) => [f.id, f])), [kit.flowers]);
  const heightOf = (f: MixFlower) => heights[f.id] ?? f.stem_options.find((o) => o.is_default)?.id ?? f.stem_options[0]?.id ?? null;
  const optionOf = (f: MixFlower, id: number | null) => f.stem_options.find((o) => o.id === id) ?? f.stem_options[0];

  const total = rows.reduce((sum, r) => sum + r.stems, 0);
  const full = total >= kit.stems.max;
  const kindsFull = kit.kinds_max !== null && rows.length >= kit.kinds_max;
  const left = Math.max(0, kit.stems.min - total);
  const packaging = kit.packagings.find((p) => p.id === packagingId) ?? null;

  const priced = mixPrice(
    rows.map((r) => {
      const f = byId.get(r.flowerId)!;
      return { stems: r.stems, stemPrice: optionOf(f, r.stemOptionId)?.stem_price ?? 0, salePercent: f.sale_percent };
    }),
    packaging?.price ?? 0,
  );
  const oldPrice = priced.base > priced.price ? priced.base : null;

  const mix: MixChoice = {
    flowers: rows.map((r) => ({ productId: r.flowerId, stemOptionId: r.stemOptionId, stems: r.stems, photo: byId.get(r.flowerId)?.photo?.thumb ?? null })),
    packagingId,
  };
  const key = lineKey(product.id, undefined, mix);
  const inCart = useCart().find((l) => l.key === key)?.quantity ?? 0;
  const ready = rows.length > 0 && left === 0;

  const setStems = (f: MixFlower, stems: number) => {
    setRows((current) => {
      const found = current.find((r) => r.flowerId === f.id);
      if (stems <= 0) return current.filter((r) => r.flowerId !== f.id);
      if (found) return current.map((r) => (r.flowerId === f.id ? { ...r, stems } : r));

      return [...current, { flowerId: f.id, stemOptionId: heightOf(f), stems }];
    });
  };
  const setHeight = (f: MixFlower, id: number) => {
    setHeights((current) => ({ ...current, [f.id]: id }));
    setRows((current) => current.map((r) => (r.flowerId === f.id ? { ...r, stemOptionId: id } : r)));
  };

  const add = () =>
    ready &&
    cart.add({
      productId: product.id,
      path: product.path,
      name: product.name,
      photo: product.photos[0]?.thumb ?? product.photo?.thumb ?? byId.get(rows[0]?.flowerId)?.photo?.thumb ?? null,
      details: mixDetails(
        mix,
        (id) => byId.get(id)?.name,
        (id) => kit.flowers.flatMap((f) => f.stem_options).find((o) => o.id === id)?.name,
        packaging?.name,
      ),
      price: priced.price,
      oldPrice,
      mix,
    });

  const colors = [...new Map(kit.flowers.flatMap((f) => f.colors).map((c) => [c.code, c])).values()];
  const shown = color ? kit.flowers.filter((f) => f.colors.some((c) => c.code === color)) : kit.flowers;

  const button = inCart > 0 ? (
    <div className="flex items-center gap-2">
      <div className="w-32 sm:w-36">
        <QuantityStepper lineKey={key} quantity={inCart} />
      </div>
      <Link
        href={`/${locale}/checkout`}
        aria-label={tp("checkout")}
        className="press flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-primary px-4 font-bold text-primary-ink hover:bg-primary-hover"
      >
        <ShoppingBasketIcon className="size-4" />
        <span className="hidden sm:inline">{tp("checkout")}</span>
      </Link>
    </div>
  ) : (
    <button
      type="button"
      onClick={add}
      disabled={!ready}
      className={cn(
        "press flex h-12 min-w-40 items-center justify-center rounded-2xl px-6 font-bold transition-colors",
        // Until the minimum: what is missing, on grey (a faded pink "Add" read as broken); then it lights up.
        ready ? "bg-primary text-primary-ink hover:bg-primary-hover" : "cursor-default bg-chip-hover text-ink",
      )}
    >
      {ready ? tp("add") : t("addMore", { count: left })}
    </button>
  );
  // Nothing chosen yet: "from N", as the tile in the catalogue says, instead of a big 0.
  const priceShown = rows.length === 0
    ? { price: product.price, oldPrice: null, from: { before: tp("fromBefore"), after: tp("fromAfter") } }
    : { price: priced.price, oldPrice, from: undefined };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Heading className="font-display text-[32px] leading-[1.05] font-bold tracking-tight">{product.name}</Heading>
        {product.description && <ProductDescription text={product.description} inWindow={inWindow} title={false} className="max-w-2xl" />}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[minmax(0,1fr)_300px] lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
        <section className="flex min-w-0 flex-col gap-3">
          <h3 className="font-bold">{t("pick")}</h3>
          {colors.length > 1 && (
            <div className="flex flex-wrap gap-2">
              <ColorPill active={color === null} onClick={() => setColor(null)}>
                {t("allColors")}
              </ColorPill>
              {colors.map((c) => (
                <ColorPill key={c.code} active={color === c.code} onClick={() => setColor(color === c.code ? null : c.code)}>
                  <Swatch color={c.color} />
                  {c.name}
                </ColorPill>
              ))}
            </div>
          )}

          {/* In the window the list scrolls in its own block (from sm; a phone's window is the whole screen), so
              "Your bouquet" and the button stay beside it instead of a long window. */}
          <ul
            className={cn(
              "flex flex-col divide-y divide-line",
              inWindow && "sm:-mr-2 sm:max-h-[min(60vh,560px)] sm:overflow-y-auto sm:overscroll-contain sm:pr-2 sm:[scrollbar-width:thin]",
            )}
          >
            {shown.map((f) => {
              const row = rows.find((r) => r.flowerId === f.id);
              const option = optionOf(f, row?.stemOptionId ?? heightOf(f));
              const perStem = option?.stem_price ?? 0;
              const salePrice = f.sale_percent ? Math.round((perStem * (100 - f.sale_percent)) / 100) : null;
              const canAdd = !full && (row !== undefined || !kindsFull);

              return (
                <li key={f.id} className="flex items-center gap-2.5 py-3 sm:gap-3">
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-2xl bg-chip sm:size-16">
                    {f.photo && <Image src={f.photo.thumb} alt="" fill sizes="64px" className="object-cover" />}
                    {f.sale_percent && (
                      <span className="absolute top-0.5 left-0.5 rounded-md bg-accent px-1 text-[10px] leading-4 font-bold text-white">−{f.sale_percent}%</span>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-[15px] leading-snug font-semibold sm:text-base">{f.name}</span>
                    <span className="flex flex-wrap items-baseline gap-x-1.5 text-sm text-muted">
                      {salePrice !== null ? (
                        <>
                          <span className="font-bold text-accent">
                            <Money value={salePrice} />
                          </span>
                          <s>
                            <Money value={perStem} />
                          </s>
                        </>
                      ) : (
                        <span className="font-bold text-ink">
                          <Money value={perStem} />
                        </span>
                      )}
                      {t("perStem")}
                    </span>
                    {f.stem_options.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {f.stem_options.map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            aria-pressed={o.id === option?.id}
                            onClick={() => setHeight(f, o.id)}
                            className={cn(
                              "rounded-xl border-2 px-2.5 py-0.5 text-xs font-bold",
                              o.id === option?.id ? "border-ink bg-surface" : "border-transparent bg-chip hover:bg-chip-hover",
                            )}
                          >
                            {o.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {row ? (
                    <span className="flex shrink-0 items-center rounded-2xl bg-chip p-0.5 sm:gap-1 sm:p-1">
                      <button
                        type="button"
                        aria-label={tp("fewer")}
                        onClick={() => setStems(f, row.stems - 1)}
                        className="flex size-8 items-center justify-center rounded-xl hover:bg-surface sm:size-9"
                      >
                        <MinusIcon className="size-4" />
                      </button>
                      <span className="w-6 text-center font-bold tabular-nums sm:w-7">{row.stems}</span>
                      <button
                        type="button"
                        aria-label={tp("moreStems")}
                        disabled={full}
                        onClick={() => setStems(f, row.stems + 1)}
                        className="flex size-8 items-center justify-center rounded-xl hover:bg-surface disabled:opacity-30 sm:size-9"
                      >
                        <PlusIcon className="size-4" />
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label={tp("addOne")}
                      title={kindsFull ? t("kindsMax", { max: kit.kinds_max ?? 0 }) : undefined}
                      disabled={!canAdd}
                      onClick={() => setStems(f, 1)}
                      className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-chip hover:bg-chip-hover disabled:opacity-30 sm:size-11"
                    >
                      <PlusIcon className="size-5" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* "Your bouquet": beside the list, staying in sight as it scrolls; on a phone under it, the price in the bar. */}
        <aside className="flex flex-col gap-4 rounded-[1.6rem] bg-page p-4 md:sticky md:top-4 sm:p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-xl font-bold">{t("yours")}</h3>
            {total > 0 && <span className="text-sm font-bold text-muted">{t("stems", { count: total })}</span>}
          </div>

          <BouquetProgress rows={rows} byId={byId} total={total} min={kit.stems.min} />

          {rows.length === 0 ? (
            <p className="text-sm text-muted">{t("empty", { min: kit.stems.min })}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {rows.map((r) => {
                const f = byId.get(r.flowerId)!;
                const o = optionOf(f, r.stemOptionId);
                return (
                  <li key={r.flowerId} className="flex items-center gap-2 text-sm motion-safe:animate-rise-in">
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="font-semibold">{f.name}</span>
                      {f.stem_options.length > 1 && o && <span className="text-muted"> · {o.name}</span>}
                    </span>
                    <span className="shrink-0 overflow-hidden font-bold tabular-nums">
                      × <span key={r.stems} className="inline-block motion-safe:animate-tick">{r.stems}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={t("remove")}
                      onClick={() => setStems(f, 0)}
                      className="press flex size-7 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink"
                    >
                      <XIcon className="size-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {full || kindsFull || (ready && total % 2 === 0) ? (
            <div className="flex flex-col gap-1 text-sm">
              {full && <p className="text-muted">{t("max", { max: kit.stems.max })}</p>}
              {kindsFull && !full && <p className="text-muted">{t("kindsMax", { max: kit.kinds_max ?? 0 })}</p>}
              {ready && total % 2 === 0 && <p className="rounded-xl bg-surface px-3 py-2 text-muted">{t("odd")}</p>}
            </div>
          ) : null}

          {kit.packagings.length > 1 && (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-bold">{tp("packaging")}</span>
              <div className="flex flex-wrap gap-2">
                {kit.packagings.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={p.id === packagingId}
                    onClick={() => setPackagingId(p.id)}
                    className={cn(
                      "flex min-h-11 flex-col items-center justify-center rounded-2xl border-2 px-3 py-1 text-sm leading-tight font-bold",
                      p.id === packagingId ? "border-ink bg-surface" : "border-transparent bg-surface/60 hover:bg-surface",
                    )}
                  >
                    {p.name}
                    <span className="mt-0.5 text-[13px] font-semibold text-muted">{p.price > 0 ? <>+<Money value={p.price} /></> : tp("free")}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="hidden flex-col gap-3 border-t border-line pt-4 sm:flex">
            <Price price={priceShown.price} oldPrice={priceShown.oldPrice} from={priceShown.from} size="lg" />
            {button}
          </div>

          {/* Delivery, payment, contacts — quiet, under the button, without a box of their own (the panel is the box). */}
          {service && <div className="border-t border-line pt-4 [&>ul]:bg-transparent [&>ul]:p-0 [&>ul]:text-[13px]">{service}</div>}
        </aside>
      </div>

      {/* A phone: the price and the button pinned to the bottom, as on any product. */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:hidden">
        <div className="flex flex-col">
          <Price price={priceShown.price} oldPrice={priceShown.oldPrice} from={priceShown.from} />
          {total > 0 && <span className="text-xs text-muted">{t("stems", { count: total })}</span>}
        </div>
        {button}
      </div>
    </div>
  );
}

function ColorPill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex items-center gap-1.5 rounded-full border-2 px-3 py-1 text-sm font-semibold",
        active ? "border-ink bg-surface" : "border-transparent bg-chip hover:bg-chip-hover",
      )}
    >
      {children}
    </button>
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

const BUBBLES = 15;

/**
 * The bouquet taking shape: a bar up to the minimum, and a round photo for every stem put in — each one pops in as
 * it is added; the stems still needed for the minimum are empty dashed rings to fill.
 */
function BouquetProgress({ rows, byId, total, min }: { rows: Row[]; byId: Map<number, MixFlower>; total: number; min: number }) {
  const t = useTranslations("mix");
  const stems = rows.flatMap((r) => Array.from({ length: r.stems }, (_, i) => ({ key: `${r.flowerId}-${i}`, photo: byId.get(r.flowerId)?.photo?.thumb ?? null })));
  const shown = stems.slice(0, BUBBLES);
  const empty = Math.max(0, Math.min(min, BUBBLES) - shown.length);
  const done = total >= min;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <div className="h-2 overflow-hidden rounded-full bg-surface">
          <div
            className={cn("h-full rounded-full transition-[width,background-color] duration-300 ease-out", done ? "bg-olive" : "bg-accent")}
            style={{ width: `${Math.min(100, (total / min) * 100)}%` }}
          />
        </div>
        <span className={cn("text-xs font-bold", done ? "text-olive" : "text-muted")}>
          {done ? t("ready") : t("progress", { count: total, min })}
        </span>
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-hidden>
        {shown.map((s) => (
          <li key={s.key} className="relative size-9 overflow-hidden rounded-full bg-chip ring-2 ring-surface motion-safe:animate-pop-in">
            {s.photo && <Image src={s.photo} alt="" fill sizes="36px" className="object-cover" />}
          </li>
        ))}
        {stems.length > BUBBLES && (
          <li className="flex size-9 items-center justify-center rounded-full bg-surface text-xs font-bold text-muted">+{stems.length - BUBBLES}</li>
        )}
        {Array.from({ length: empty }, (_, i) => (
          <li key={`empty-${i}`} className="size-9 rounded-full border-2 border-dashed border-line" />
        ))}
      </ul>
    </div>
  );
}
