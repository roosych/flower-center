"use client";

import { useQuery } from "@tanstack/react-query";
import {
    FlowerIcon,
    GiftIcon,
    MinusIcon,
    PlusIcon,
    SearchIcon,
    SparklesIcon,
    Trash2Icon,
    XIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { FieldErrors } from "@/components/form-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { useDebounced } from "@/hooks/use-debounced";
import { api } from "@/lib/api/client";
import type { MixFlowerChoice, OrderLine, OrderProduct } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";

/** A line being filled in: the product and, for a constructor, the choice. */
export interface LineDraft {
    key: string;
    product_id: number;
    quantity: number;
    stems?: number;
    stem_option_id?: number | null;
    packaging_id?: number | null;
    /** The mixed bouquet: its flowers. */
    flowers?: MixFlowerChoice[];
}

let counter = 0;
export const lineKey = () => `line-${++counter}`;

/** A new line with the product's default choice; for a partner, from the product's minimum. */
export function newLine(product: OrderProduct, wholesale = false): LineDraft {
    const c = product.constructor;
    if (product.mix) {
        const pack =
            product.mix.packagings.find((p) => p.is_default) ??
            product.mix.packagings[0];
        return {
            key: lineKey(),
            product_id: product.id,
            quantity: 1,
            flowers: [],
            packaging_id: pack?.id ?? null,
        };
    }
    if (!c)
        return {
            key: lineKey(),
            product_id: product.id,
            quantity: wholesale ? (product.partner_min_qty ?? 1) : 1,
        };
    const byDefault = <
        T extends { id: number; is_default: boolean; is_active?: boolean },
    >(
        list: T[],
    ) =>
        (
            list.find((o) => o.is_default && o.is_active !== false) ??
            list.find((o) => o.is_active !== false) ??
            list[0]
        )?.id ?? null;
    return {
        key: lineKey(),
        product_id: product.id,
        quantity: 1,
        stems: c.stems_default ?? c.stems_min,
        stem_option_id: byDefault(c.stem_options),
        packaging_id: byDefault(c.packagings),
    };
}

/** What is sent; an old line's colour (once chosen in the product) is left out. */
export const linePayload = ({
    key,
    ...line
}: LineDraft & { color_id?: unknown }) => {
    void key;
    const { color_id, ...rest } = line;
    void color_id;
    return rest;
};

/**
 * The order's lines: added from a search, a constructor's choice right in the line, quantity, and the price
 * the server worked out (`priced`, by position). Errors come back as "items.1.stems".
 */
export function OrderLines({
    lines,
    onChange,
    products,
    onKnow,
    priced,
    errors,
    disabled,
    partnerId = null,
}: {
    lines: LineDraft[];
    onChange: (lines: LineDraft[]) => void;
    products: Map<number, OrderProduct>;
    /** A product picked into a line: its choices are needed to draw it. */
    onKnow: (product: OrderProduct) => void;
    priced: OrderLine[] | null;
    errors: FieldErrors;
    disabled?: boolean;
    /** A partner's order: its products and prices, wholesale quantities. */
    partnerId?: number | null;
}) {
    const t = useTranslations("orderForm");
    const locale = useLocale() as ContentLocale;
    const wholesale = partnerId !== null;
    const update = (key: string, patch: Partial<LineDraft>) =>
        onChange(
            lines.map((line) =>
                line.key === key ? { ...line, ...patch } : line,
            ),
        );

    return (
        <div className="flex flex-col gap-3">
            {lines.length === 0 && (
                <p className="type-meta rounded-lg border border-dashed p-4 text-center">
                    {t("noLines")}
                </p>
            )}
            {lines.map((line, index) => {
                const product = products.get(line.product_id);
                const price = priced?.[index];
                const c = product?.constructor;
                const lineErrors = Object.entries(errors)
                    .filter(([field]) => field.startsWith(`items.${index}.`))
                    .flatMap(([, messages]) => messages);

                return (
                    <div
                        key={line.key}
                        className={cn(
                            "flex flex-col gap-3 rounded-xl border bg-card p-3",
                            lineErrors.length > 0 && "border-destructive/60",
                        )}
                    >
                        <div className="flex items-start gap-3">
                            {product?.photo || price?.photo_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={(price?.photo_url ?? product?.photo)!}
                                    alt=""
                                    className="size-14 shrink-0 rounded-lg object-cover"
                                />
                            ) : (
                                <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                                    <FlowerIcon className="size-5" />
                                </span>
                            )}
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                                <span className="font-medium">
                                    {product
                                        ? pick(product.name, locale)
                                        : price
                                          ? pick(price.name, locale)
                                          : "…"}
                                </span>
                                {price && (
                                    <span className="flex flex-wrap items-baseline gap-2 text-sm">
                                        {price.sale_percent && (
                                            <span className="text-muted-foreground line-through tabular-nums">
                                                {formatMoney(price.base_price)}
                                            </span>
                                        )}
                                        <span className="tabular-nums">
                                            {formatMoney(price.unit_price)}
                                        </span>
                                        {price.sale_percent && (
                                            <Badge
                                                variant={
                                                    price.discount_source ===
                                                    "partner"
                                                        ? "info"
                                                        : "danger"
                                                }
                                            >
                                                {price.discount_source ===
                                                "partner"
                                                    ? t("partnerDiscount", {
                                                          percent:
                                                              price.sale_percent,
                                                      })
                                                    : `−${price.sale_percent}%`}
                                            </Badge>
                                        )}
                                    </span>
                                )}
                                {wholesale &&
                                    product &&
                                    (product.partner_min_qty ||
                                        product.partner_qty_step) && (
                                        <span className="type-meta">
                                            {t("packing", {
                                                min:
                                                    product.partner_min_qty ??
                                                    1,
                                                step:
                                                    product.partner_qty_step ??
                                                    1,
                                            })}
                                        </span>
                                    )}
                            </div>
                            <Quantity
                                value={line.quantity}
                                onChange={(quantity) =>
                                    update(line.key, { quantity })
                                }
                                disabled={disabled}
                                step={
                                    wholesale
                                        ? (product?.partner_qty_step ?? 1)
                                        : 1
                                }
                                min={
                                    wholesale
                                        ? (product?.partner_min_qty ?? 1)
                                        : 1
                                }
                                max={wholesale ? 9999 : 99}
                            />
                            <span className="w-20 pt-1.5 text-right font-semibold tabular-nums">
                                {price ? formatMoney(price.total) : "—"}
                            </span>
                            {!disabled && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={t("removeLine")}
                                    onClick={() =>
                                        onChange(
                                            lines.filter(
                                                (l) => l.key !== line.key,
                                            ),
                                        )
                                    }
                                >
                                    <Trash2Icon />
                                </Button>
                            )}
                        </div>

                        {product?.mix && (
                            <MixEditor
                                mix={product.mix}
                                flowers={line.flowers ?? []}
                                packagingId={line.packaging_id ?? null}
                                onChange={(patch) => update(line.key, patch)}
                                disabled={disabled}
                            />
                        )}
                        {c && (
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                <label className="flex flex-col gap-1.5 text-sm">
                                    <span className="font-medium">
                                        {t("stems")}
                                    </span>
                                    <Input
                                        inputMode="numeric"
                                        value={line.stems ?? ""}
                                        disabled={disabled}
                                        onChange={(e) =>
                                            update(line.key, {
                                                stems:
                                                    Number(
                                                        e.target.value.replace(
                                                            /\D/g,
                                                            "",
                                                        ),
                                                    ) || undefined,
                                            })
                                        }
                                        className="tabular-nums"
                                    />
                                    {c.stems_presets.length > 0 && (
                                        <span className="flex flex-wrap gap-1">
                                            {c.stems_presets.map((n) => (
                                                <button
                                                    key={n}
                                                    type="button"
                                                    disabled={disabled}
                                                    onClick={() =>
                                                        update(line.key, {
                                                            stems: n,
                                                        })
                                                    }
                                                    className={cn(
                                                        "rounded-full border px-2 py-0.5 text-xs tabular-nums",
                                                        line.stems === n &&
                                                            "border-primary bg-primary/10",
                                                    )}
                                                >
                                                    {n}
                                                </button>
                                            ))}
                                        </span>
                                    )}
                                </label>
                                {c.stem_options.length > 0 && (
                                    <Choice
                                        label={t("height")}
                                        value={line.stem_option_id}
                                        disabled={disabled}
                                        onChange={(stem_option_id) =>
                                            update(line.key, { stem_option_id })
                                        }
                                        // The price per stem of each height; what is not sold now is marked.
                                        options={c.stem_options.map((o) => ({
                                            id: o.id,
                                            label: `${pick(o.name, locale)} · ${formatMoney(o.stem_price)}${o.is_active ? "" : ` · ${t("notOnSale")}`}`,
                                        }))}
                                    />
                                )}
                                {c.packagings.length > 0 && (
                                    <Choice
                                        label={t("packaging")}
                                        value={line.packaging_id}
                                        disabled={disabled}
                                        onChange={(packaging_id) =>
                                            update(line.key, { packaging_id })
                                        }
                                        options={c.packagings.map((o) => ({
                                            id: o.id,
                                            label: `${pick(o.name, locale)}${o.price ? ` · +${formatMoney(o.price)}` : ""}`,
                                        }))}
                                    />
                                )}
                            </div>
                        )}
                        {lineErrors.length > 0 && (
                            <p className="text-sm text-destructive">
                                {lineErrors[0]}
                            </p>
                        )}
                    </div>
                );
            })}
            {!disabled && (
                <div className="flex flex-wrap gap-2">
                    <ProductPicker
                        label={t("addProduct")}
                        icon={PlusIcon}
                        partnerId={partnerId}
                        onPick={(product) => {
                            onKnow(product);
                            onChange([...lines, newLine(product, wholesale)]);
                        }}
                    />
                    <ProductPicker
                        label={t("addAddon")}
                        icon={GiftIcon}
                        type="addon"
                        partnerId={partnerId}
                        onPick={(product) => {
                            onKnow(product);
                            onChange([...lines, newLine(product, wholesale)]);
                        }}
                    />
                </div>
            )}
        </div>
    );
}

type Mix = NonNullable<OrderProduct["mix"]>;

/**
 * The mixed bouquet in a line: its flowers (each with a height and stems), the wrapping and the totals. The site's
 * limits are shown, not enforced: staff may go beyond them (a height not on sale, more stems, more kinds).
 */
function MixEditor({
    mix,
    flowers,
    packagingId,
    onChange,
    disabled,
}: {
    mix: Mix;
    flowers: MixFlowerChoice[];
    packagingId: number | null;
    onChange: (patch: Partial<LineDraft>) => void;
    disabled?: boolean;
}) {
    const t = useTranslations("orderForm");
    const locale = useLocale() as ContentLocale;
    const total = flowers.reduce((sum, f) => sum + (f.stems || 0), 0);
    const kinds = new Set(flowers.map((f) => f.product_id)).size;
    const setFlowers = (next: MixFlowerChoice[]) => onChange({ flowers: next });
    const change = (index: number, patch: Partial<MixFlowerChoice>) =>
        setFlowers(
            flowers.map((f, i) => (i === index ? { ...f, ...patch } : f)),
        );
    const add = (flower: Mix["flowers"][number]) => {
        const option =
            flower.stem_options.find((o) => o.is_default && o.is_active) ??
            flower.stem_options.find((o) => o.is_active) ??
            flower.stem_options[0];
        setFlowers([
            ...flowers,
            {
                product_id: flower.id,
                stem_option_id: option?.id ?? null,
                stems: 1,
            },
        ]);
    };
    const warnings = [
        total < mix.stems_min && t("mixBelowMin", { min: mix.stems_min }),
        total > mix.stems_max && t("mixAboveMax", { max: mix.stems_max }),
        mix.kinds_max !== null &&
            kinds > mix.kinds_max &&
            t("mixKinds", { count: kinds, max: mix.kinds_max }),
    ].filter(Boolean) as string[];

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
                <span className="text-sm font-medium">{t("mixFlowers")}</span>
                {flowers.length === 0 && (
                    <p className="type-meta rounded-lg border border-dashed p-3 text-center">
                        {t("noFlowersYet")}
                    </p>
                )}
                {flowers.map((row, index) => {
                    const flower = mix.flowers.find(
                        (f) => f.id === row.product_id,
                    );
                    return (
                        <div
                            key={`${row.product_id}-${index}`}
                            className="grid grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,11rem)_5rem_2rem] items-center gap-2"
                        >
                            {flower?.photo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={flower.photo}
                                    alt=""
                                    className="size-9 rounded-md object-cover"
                                />
                            ) : (
                                <span className="flex size-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                    <FlowerIcon className="size-4" />
                                </span>
                            )}
                            <span className="flex min-w-0 items-center gap-1.5 text-sm">
                                <span className="truncate">
                                    {flower
                                        ? pick(flower.name, locale)
                                        : `#${row.product_id}`}
                                </span>
                                {flower?.sale_percent && (
                                    <Badge variant="danger">
                                        −{flower.sale_percent}%
                                    </Badge>
                                )}
                            </span>
                            <Select
                                value={
                                    row.stem_option_id
                                        ? String(row.stem_option_id)
                                        : null
                                }
                                disabled={disabled || !flower}
                                onValueChange={(next) =>
                                    next &&
                                    change(index, {
                                        stem_option_id: Number(next),
                                    })
                                }
                            >
                                <SelectTrigger
                                    className="w-full"
                                    aria-label={t("height")}
                                >
                                    <SelectValue>
                                        {() => {
                                            const o = flower?.stem_options.find(
                                                (x) =>
                                                    x.id === row.stem_option_id,
                                            );
                                            return o
                                                ? `${pick(o.name, locale)} · ${formatMoney(o.stem_price)}`
                                                : "—";
                                        }}
                                    </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                    {flower?.stem_options.map((o) => (
                                        <SelectItem
                                            key={o.id}
                                            value={String(o.id)}
                                        >
                                            {`${pick(o.name, locale)} · ${formatMoney(o.stem_price)}${o.is_active ? "" : ` · ${t("notOnSale")}`}`}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Input
                                inputMode="numeric"
                                value={row.stems || ""}
                                disabled={disabled}
                                aria-label={t("stems")}
                                onChange={(e) =>
                                    change(index, {
                                        stems: Math.min(
                                            1001,
                                            Number(
                                                e.target.value.replace(
                                                    /\D/g,
                                                    "",
                                                ),
                                            ) || 0,
                                        ),
                                    })
                                }
                                className="tabular-nums"
                            />
                            {!disabled && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={t("removeFlower")}
                                    onClick={() =>
                                        setFlowers(
                                            flowers.filter(
                                                (_, i) => i !== index,
                                            ),
                                        )
                                    }
                                >
                                    <XIcon />
                                </Button>
                            )}
                        </div>
                    );
                })}
                {!disabled && (
                    <FlowerPicker mix={mix} chosen={flowers} onPick={add} />
                )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {mix.packagings.length > 0 && (
                    <Choice
                        label={t("packaging")}
                        value={packagingId}
                        disabled={disabled}
                        onChange={(packaging_id) => onChange({ packaging_id })}
                        options={mix.packagings.map((o) => ({
                            id: o.id,
                            label: `${pick(o.name, locale)}${o.price ? ` · +${formatMoney(o.price)}` : ""}`,
                        }))}
                    />
                )}
                <div className="flex flex-col justify-end gap-0.5 text-sm sm:col-span-1 lg:col-span-3">
                    <span className="font-medium tabular-nums">
                        {t("mixTotal", { count: total })}
                    </span>
                    {warnings.map((w) => (
                        <span
                            key={w}
                            className="text-amber-700 dark:text-amber-400"
                        >
                            {w}
                        </span>
                    ))}
                </div>
            </div>
        </div>
    );
}

/** The mix's flowers not in the bouquet yet. */
function FlowerPicker({
    mix,
    chosen,
    onPick,
}: {
    mix: Mix;
    chosen: MixFlowerChoice[];
    onPick: (flower: Mix["flowers"][number]) => void;
}) {
    const t = useTranslations("orderForm");
    const locale = useLocale() as ContentLocale;
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const needle = text.trim().toLowerCase();
    const left = mix.flowers.filter(
        (f) => !chosen.some((c) => c.product_id === f.id),
    );
    const shown = left.filter(
        (f) =>
            !needle ||
            [f.name.az, f.name.ru, f.sku].some((v) =>
                v?.toLowerCase().includes(needle),
            ),
    );

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
                render={
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="self-start"
                    />
                }
            >
                <SparklesIcon /> {t("addFlower")}
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0" align="start">
                <div className="flex items-center gap-2 border-b px-3">
                    <SearchIcon className="size-4 text-muted-foreground" />
                    <input
                        autoFocus
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder={t("searchProduct")}
                        className="h-10 flex-1 bg-transparent text-sm outline-none"
                    />
                </div>
                <div className="max-h-72 overflow-y-auto p-1">
                    {left.length === 0 ? (
                        <p className="type-meta p-4 text-center">
                            {t("allFlowersIn")}
                        </p>
                    ) : shown.length === 0 ? (
                        <p className="type-meta p-4 text-center">
                            {t("nothingFound")}
                        </p>
                    ) : (
                        shown.map((flower) => {
                            const cheapest = Math.min(
                                ...flower.stem_options
                                    .filter((o) => o.is_active)
                                    .map((o) => o.stem_price),
                            );
                            return (
                                <button
                                    key={flower.id}
                                    type="button"
                                    onClick={() => {
                                        onPick(flower);
                                        setOpen(false);
                                        setText("");
                                    }}
                                    className="flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-muted"
                                >
                                    {flower.photo ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={flower.photo}
                                            alt=""
                                            className="size-8 rounded-md object-cover"
                                        />
                                    ) : (
                                        <span className="flex size-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                            <FlowerIcon className="size-4" />
                                        </span>
                                    )}
                                    <span className="flex min-w-0 flex-1 flex-col">
                                        <span className="truncate text-sm font-medium">
                                            {pick(flower.name, locale)}
                                        </span>
                                        {Number.isFinite(cheapest) && (
                                            <span className="type-meta tabular-nums">
                                                {formatMoney(cheapest)}
                                            </span>
                                        )}
                                    </span>
                                    {flower.sale_percent && (
                                        <Badge variant="danger">
                                            −{flower.sale_percent}%
                                        </Badge>
                                    )}
                                </button>
                            );
                        })
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}

/** − n +, by `step`; the number can be typed too (a partner orders 40 packs, not 40 clicks). */
function Quantity({
    value,
    onChange,
    disabled,
    step = 1,
    min = 1,
    max = 99,
}: {
    value: number;
    onChange: (value: number) => void;
    disabled?: boolean;
    step?: number;
    min?: number;
    max?: number;
}) {
    return (
        <span className="flex items-center rounded-lg border">
            <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={
                    disabled || value - step < Math.min(min, 1) || value <= 1
                }
                onClick={() => onChange(Math.max(1, value - step))}
                aria-label="−"
            >
                <MinusIcon />
            </Button>
            <input
                inputMode="numeric"
                value={value}
                disabled={disabled}
                onChange={(e) =>
                    onChange(
                        Math.min(
                            max,
                            Math.max(
                                1,
                                Number(e.target.value.replace(/\D/g, "")) || 1,
                            ),
                        ),
                    )
                }
                className={cn(
                    "bg-transparent text-center text-sm tabular-nums outline-none",
                    max > 99 ? "w-12" : "w-7",
                )}
                aria-label="quantity"
            />
            <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={disabled || value + step > max}
                onClick={() => onChange(Math.min(max, value + step))}
                aria-label="+"
            >
                <PlusIcon />
            </Button>
        </span>
    );
}

function Choice({
    label,
    value,
    onChange,
    options,
    disabled,
}: {
    label: string;
    value: number | null | undefined;
    onChange: (value: number) => void;
    options: { id: number; label: string; swatch?: string | null }[];
    disabled?: boolean;
}) {
    const current = options.find((o) => o.id === value);
    return (
        <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">{label}</span>
            <Select
                value={value ? String(value) : null}
                disabled={disabled}
                onValueChange={(next) => next && onChange(Number(next))}
            >
                <SelectTrigger className="w-full">
                    <SelectValue>
                        {() => (
                            <span className="flex items-center gap-2 truncate">
                                {current?.swatch && (
                                    <span
                                        className="size-3 rounded-full border"
                                        style={{ background: current.swatch }}
                                    />
                                )}
                                {current?.label ?? "—"}
                            </span>
                        )}
                    </SelectValue>
                </SelectTrigger>
                <SelectContent>
                    {options.map((o) => (
                        <SelectItem key={o.id} value={String(o.id)}>
                            {o.swatch && (
                                <span
                                    className="size-3 rounded-full border"
                                    style={{ background: o.swatch }}
                                />
                            )}
                            {o.label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </label>
    );
}

/** A search over active products (or add-ons): a click adds it to the order. */
function ProductPicker({
    label,
    icon: Icon,
    type,
    partnerId,
    onPick,
}: {
    label: string;
    icon: typeof PlusIcon;
    type?: "addon";
    partnerId: number | null;
    onPick: (product: OrderProduct) => void;
}) {
    const t = useTranslations("orderForm");
    const locale = useLocale() as ContentLocale;
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const search = useDebounced(text.trim());
    const { data, isFetching } = useQuery({
        queryKey: ["orders", "products", type ?? "all", search, partnerId],
        queryFn: async () =>
            (
                await api<{ data: OrderProduct[] }>(
                    `/orders/products?search=${encodeURIComponent(search)}${type ? `&type=${type}` : ""}${partnerId ? `&partner_id=${partnerId}` : ""}`,
                )
            ).data,
        enabled: open,
        staleTime: 30_000,
    });

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger render={<Button type="button" variant="outline" />}>
                <Icon /> {label}
            </PopoverTrigger>
            <PopoverContent className="w-96 p-0" align="start">
                <div className="flex items-center gap-2 border-b px-3">
                    <SearchIcon className="size-4 text-muted-foreground" />
                    <input
                        autoFocus
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder={t("searchProduct")}
                        className="h-10 flex-1 bg-transparent text-sm outline-none"
                    />
                </div>
                <div className="max-h-80 overflow-y-auto p-1">
                    {data?.length === 0 && !isFetching && (
                        <p className="type-meta p-4 text-center">
                            {t("nothingFound")}
                        </p>
                    )}
                    {data?.map((product) => (
                        <button
                            key={product.id}
                            type="button"
                            onClick={() => {
                                onPick(product);
                                setOpen(false);
                                setText("");
                            }}
                            className="flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-muted"
                        >
                            {product.photo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={product.photo}
                                    alt=""
                                    className="size-9 rounded-md object-cover"
                                />
                            ) : (
                                <span className="flex size-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                    <FlowerIcon className="size-4" />
                                </span>
                            )}
                            <span className="flex min-w-0 flex-1 flex-col">
                                <span className="truncate text-sm font-medium">
                                    {pick(product.name, locale)}
                                </span>
                                <span className="type-meta">
                                    {product.mix
                                        ? t("mixFrom", {
                                              price: formatMoney(product.price),
                                          })
                                        : product.constructor
                                          ? t("constructorFrom", {
                                                price: formatMoney(
                                                    product.price,
                                                ),
                                            })
                                          : formatMoney(product.price)}
                                </span>
                            </span>
                        </button>
                    ))}
                </div>
            </PopoverContent>
        </Popover>
    );
}
