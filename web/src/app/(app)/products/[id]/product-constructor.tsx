"use client";

import { useQuery } from "@tanstack/react-query";
import { CalculatorIcon, CheckIcon, PlusIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { FieldErrors } from "@/components/form-fields";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { StockPicker, useStockOptions } from "@/components/stock-picker";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api/client";
import type { Packaging } from "@/lib/api/types";
import { formatMoney, moneyInput, parseMoney } from "@/lib/money";
import { type ContentLocale, type Translated, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";

/** A height in centimetres (null while being typed), its price per stem and the stock item it is taken from. */
export type StemRow = {
    key: string;
    id?: number;
    height: number | null;
    stem_price: number | null;
    stock_item_id: number | null;
    is_default: boolean;
    is_active: boolean;
};

/** "60 см" / "60 sm": how the API labels a height in each language. */
export const heightLabel = (height: number | null, locale: ContentLocale) =>
    height ? `${height} ${locale === "az" ? "sm" : "см"}` : "…";
export type PackagingChoice = { id: number; is_default: boolean };
export type Stems = {
    min: string;
    max: string;
    step: string;
    default: string;
    presets: number[];
};

export type ConstructorDraft = {
    stems: Stems;
    stemOptions: StemRow[];
    packagings: PackagingChoice[];
};

let nextKey = 0;
export const newKey = () => `new-${++nextKey}`;

/** A colour adjective agreed with the noun it follows in Russian: «Белый» → «белая» after «Хризантема», «белые» after «Розы». */
function agree(adjective: string, noun: string) {
    const word = adjective.toLowerCase();
    const last = noun.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
    const ending = /(ый|ий|ой)$/.exec(word)?.[1];
    if (!ending) return word;
    const stem = word.slice(0, -2);
    const soft = ending === "ий";
    if (/[ыи]$/.test(last)) return stem + (soft ? "ие" : "ые");
    if (/[ая]$/.test(last)) return stem + (soft ? "яя" : "ая");
    if (/[оеё]$/.test(last)) return stem + (soft ? "ее" : "ое");
    return word;
}

/**
 * The name with the flower's colour in it, in place of the one it had: «Хризантема» + Белый → «Хризантема белая»,
 * «Xrizantema» + Ağ → «Ağ xrizantema», dropping a copy's «(копия)». A language with no name yet is left as it is; the result
 * can be edited.
 */
export function nameWithColor(
    name: Translated,
    before: Translated | null,
    after: Translated | null,
): Translated {
    const next: Translated = { ...name };
    for (const locale of ["az", "ru"] as const) {
        // A copy's mark goes too: a copy is made to become another colour ("Роза белая (копия)" → "Роза красная").
        let base = (name[locale] ?? "")
            .replace(/\s*\((копия|kopya)\)\s*$/i, "")
            .trim();
        if (!base) continue;
        const lower = base.toLowerCase();
        if (locale === "ru") {
            const old = before?.ru ? ` ${agree(before.ru, base)}` : null;
            if (old && lower.endsWith(old))
                base = base.slice(0, -old.length).trim();
            const color = after?.ru ? agree(after.ru, base) : null;
            next.ru = color ? `${base} ${color}` : base;
        } else {
            const old = before?.az ? `${before.az.toLowerCase()} ` : null;
            if (old && lower.startsWith(old))
                base = base.slice(old.length).trim();
            base = after?.az
                ? base.charAt(0).toLowerCase() + base.slice(1)
                : base.charAt(0).toUpperCase() + base.slice(1);
            next.az = after?.az ? `${after.az} ${base}` : base;
        }
    }
    return next;
}

/** What the storefront charges, the same way the API does: stems × price per stem + wrapping, sale rounded to manats. */
export function constructorPrice(
    stems: number,
    stemPrice: number,
    packaging: number,
    sale: number | null,
) {
    const base = stems * stemPrice + packaging;
    return {
        base,
        price: sale
            ? Math.round((base * (100 - sale)) / 100 / 100) * 100
            : base,
    };
}

/**
 * How one flower in one colour is sold by the stem: how many stems (with quick presets), the heights (each with its
 * price per stem, stock item, sold now) and the wrappings offered; with a calculator to check the price. A height
 * not there now is switched off, not removed. Its other colours are products of their own.
 */
export function ConstructorSection({
    draft,
    onChange,
    saleToday,
    errors,
}: {
    draft: ConstructorDraft;
    onChange: (draft: ConstructorDraft) => void;
    saleToday: number | null;
    errors: FieldErrors;
}) {
    const t = useTranslations("productForm");
    const ts = useTranslations("stock");
    const packagings = useQuery({
        queryKey: ["packagings"],
        queryFn: async () =>
            (await api<{ data: Packaging[] }>("/packagings")).data,
    });
    const stock = useStockOptions();
    const set = (patch: Partial<ConstructorDraft>) =>
        onChange({ ...draft, ...patch });
    const setStems = (patch: Partial<Stems>) =>
        set({ stems: { ...draft.stems, ...patch } });
    const [preset, setPreset] = useState("");
    const error = (key: string) => errors[key]?.[0];
    const rowError = (list: string, index: number) =>
        Object.entries(errors).find(([key]) =>
            key.startsWith(`${list}.${index}.`),
        )?.[1]?.[0];

    const addPreset = () => {
        const n = Number(preset);
        if (Number.isInteger(n) && n > 0 && !draft.stems.presets.includes(n))
            setStems({
                presets: [...draft.stems.presets, n].sort((a, b) => a - b),
            });
        setPreset("");
    };

    return (
        <div className="flex flex-col gap-6">
            {/* Quantity */}
            <div className="flex flex-col gap-3">
                <h3 className="text-sm font-medium">{t("stemsTitle")}</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {(["min", "max", "step", "default"] as const).map((key) => (
                        <label
                            key={key}
                            className="flex flex-col gap-1.5 text-sm"
                        >
                            <span className="text-muted-foreground">
                                {t(`stems.${key}`)}
                            </span>
                            <Input
                                inputMode="numeric"
                                value={draft.stems[key]}
                                onChange={(event) =>
                                    setStems({
                                        [key]: event.target.value.replace(
                                            /\D/g,
                                            "",
                                        ),
                                    })
                                }
                                aria-invalid={
                                    error(`stems_${key}`) ? true : undefined
                                }
                                className="tabular-nums"
                            />
                            {error(`stems_${key}`) && (
                                <FieldError>{error(`stems_${key}`)}</FieldError>
                            )}
                        </label>
                    ))}
                </div>
                <div className="flex flex-col gap-1.5">
                    <span className="text-sm text-muted-foreground">
                        {t("presets")}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {draft.stems.presets.map((n) => (
                            <span
                                key={n}
                                className="inline-flex items-center gap-1 rounded-full border bg-card py-0.5 pl-3 pr-1 text-sm tabular-nums"
                            >
                                {n}
                                <button
                                    type="button"
                                    aria-label={t("removePreset")}
                                    onClick={() =>
                                        setStems({
                                            presets: draft.stems.presets.filter(
                                                (p) => p !== n,
                                            ),
                                        })
                                    }
                                    className="rounded-full p-0.5 hover:bg-muted"
                                >
                                    <XIcon className="size-3" />
                                </button>
                            </span>
                        ))}
                        <Input
                            inputMode="numeric"
                            value={preset}
                            placeholder={t("presetPlaceholder")}
                            onChange={(event) =>
                                setPreset(event.target.value.replace(/\D/g, ""))
                            }
                            onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                    event.preventDefault();
                                    addPreset();
                                }
                            }}
                            onBlur={addPreset}
                            className="h-8 w-24"
                        />
                    </div>
                    {error("stems_presets") ? (
                        <FieldError>{error("stems_presets")}</FieldError>
                    ) : (
                        <p className="type-meta">{t("presetsHint")}</p>
                    )}
                </div>
            </div>

            {/* Heights */}
            <div className="flex flex-col gap-2">
                <h3 className="text-sm font-medium">{t("heightsTitle")}</h3>
                {error("stem_options") && (
                    <FieldError>{error("stem_options")}</FieldError>
                )}
                <SortableList
                    ids={draft.stemOptions.map((r) => r.key)}
                    sortable
                    onMove={(order) =>
                        set({
                            stemOptions: order.map((k) =>
                                draft.stemOptions.find((r) => r.key === k)!,
                            ),
                        })
                    }
                    className="flex flex-col gap-2"
                >
                    {draft.stemOptions.map((row, index) => (
                        <SortableRow
                            key={row.key}
                            id={row.key}
                            sortable
                            className="rounded-lg"
                        >
                            {(handle) => (
                                <div className="flex flex-col gap-1">
                                    <div
                                        className={cn(
                                            "grid grid-cols-[1.75rem_7rem_7.5rem_minmax(0,1fr)_auto_auto_2rem] items-center gap-2",
                                            !row.is_active && "opacity-60",
                                        )}
                                    >
                                        {handle}
                                        <div className="relative">
                                            <Input
                                                value={row.height ?? ""}
                                                inputMode="numeric"
                                                placeholder={t(
                                                    "heightPlaceholder",
                                                )}
                                                aria-label={t("heightName")}
                                                aria-invalid={
                                                    rowError(
                                                        "stem_options",
                                                        index,
                                                    )
                                                        ? true
                                                        : undefined
                                                }
                                                onChange={(e) => {
                                                    const digits =
                                                        e.target.value
                                                            .replace(/\D/g, "")
                                                            .slice(0, 3);
                                                    set({
                                                        stemOptions:
                                                            draft.stemOptions.map(
                                                                (r) =>
                                                                    r.key ===
                                                                    row.key
                                                                        ? {
                                                                              ...r,
                                                                              height: digits
                                                                                  ? Number(
                                                                                        digits,
                                                                                    )
                                                                                  : null,
                                                                          }
                                                                        : r,
                                                            ),
                                                    });
                                                }}
                                                className="pr-9 tabular-nums"
                                            />
                                            <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-muted-foreground">
                                                {t("heightUnit")}
                                            </span>
                                        </div>
                                        <CompactMoney
                                            value={row.stem_price}
                                            label={t("stemPrice")}
                                            onChange={(stem_price) =>
                                                set({
                                                    stemOptions:
                                                        draft.stemOptions.map(
                                                            (r) =>
                                                                r.key ===
                                                                row.key
                                                                    ? {
                                                                          ...r,
                                                                          stem_price,
                                                                      }
                                                                    : r,
                                                        ),
                                                })
                                            }
                                        />
                                        <StockPicker
                                            value={row.stock_item_id}
                                            onChange={(stock_item_id) =>
                                                set({
                                                    stemOptions:
                                                        draft.stemOptions.map(
                                                            (r) =>
                                                                r.key ===
                                                                row.key
                                                                    ? {
                                                                          ...r,
                                                                          stock_item_id,
                                                                      }
                                                                    : r,
                                                        ),
                                                })
                                            }
                                            options={stock.data ?? []}
                                            placeholder={t("heightStock")}
                                            clearLabel={ts("none")}
                                            onClear={() =>
                                                set({
                                                    stemOptions:
                                                        draft.stemOptions.map(
                                                            (r) =>
                                                                r.key ===
                                                                row.key
                                                                    ? {
                                                                          ...r,
                                                                          stock_item_id:
                                                                              null,
                                                                      }
                                                                    : r,
                                                        ),
                                                })
                                            }
                                        />
                                        <DefaultToggle
                                            checked={row.is_default}
                                            label={t("default")}
                                            onChange={() =>
                                                set({
                                                    stemOptions:
                                                        draft.stemOptions.map(
                                                            (r) => ({
                                                                ...r,
                                                                is_default:
                                                                    r.key ===
                                                                    row.key,
                                                                is_active:
                                                                    r.key ===
                                                                    row.key
                                                                        ? true
                                                                        : r.is_active,
                                                            }),
                                                        ),
                                                })
                                            }
                                        />
                                        <ActiveToggle
                                            checked={row.is_active}
                                            disabled={row.is_default}
                                            onChange={(is_active) =>
                                                set({
                                                    stemOptions:
                                                        draft.stemOptions.map(
                                                            (r) =>
                                                                r.key ===
                                                                row.key
                                                                    ? {
                                                                          ...r,
                                                                          is_active,
                                                                      }
                                                                    : r,
                                                        ),
                                                })
                                            }
                                        />
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label={t("removeRow")}
                                            onClick={() =>
                                                set({
                                                    stemOptions:
                                                        draft.stemOptions.filter(
                                                            (r) =>
                                                                r.key !==
                                                                row.key,
                                                        ),
                                                })
                                            }
                                        >
                                            <XIcon />
                                        </Button>
                                    </div>
                                    {rowError("stem_options", index) && (
                                        <p className="pl-9 text-sm text-destructive">
                                            {rowError("stem_options", index)}
                                        </p>
                                    )}
                                </div>
                            )}
                        </SortableRow>
                    ))}
                </SortableList>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="self-start"
                    onClick={() =>
                        set({
                            stemOptions: [
                                ...draft.stemOptions,
                                {
                                    key: newKey(),
                                    height: null,
                                    stem_price: null,
                                    stock_item_id: null,
                                    is_default: draft.stemOptions.length === 0,
                                    is_active: true,
                                },
                            ],
                        })
                    }
                >
                    <PlusIcon /> {t("addHeight")}
                </Button>
            </div>

            <PackagingPicker
                value={draft.packagings}
                onChange={(packagings) => set({ packagings })}
                options={packagings.data}
                errors={errors}
            />

            <Calculator
                draft={draft}
                packagings={packagings.data ?? []}
                saleToday={saleToday}
            />
        </div>
    );
}

/** The wrappings a bouquet is offered in (from the «Упаковка» list), one of them the default. */
export function PackagingPicker({
    value,
    onChange,
    options,
    errors,
}: {
    value: PackagingChoice[];
    onChange: (value: PackagingChoice[]) => void;
    options: Packaging[] | undefined;
    errors: FieldErrors;
}) {
    const t = useTranslations("productForm");
    const locale = useLocale() as ContentLocale;
    const error = (key: string) => errors[key]?.[0];

    return (
        <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">{t("packagingsTitle")}</h3>
                <Link
                    href="/packagings"
                    className="type-meta underline-offset-2 hover:underline"
                >
                    {t("managePackagings")}
                </Link>
            </div>
            {error("packagings") && (
                <FieldError>{error("packagings")}</FieldError>
            )}
            {options?.length === 0 && (
                <p className="type-meta rounded-lg border border-dashed p-3">
                    {t("noPackagings")}
                </p>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
                {options?.map((packaging) => {
                    const chosen = value.find((p) => p.id === packaging.id);
                    return (
                        <div
                            key={packaging.id}
                            className={cn(
                                "flex items-center gap-3 rounded-lg border p-2",
                                chosen && "border-primary/50 bg-primary/5",
                                !packaging.is_active && "opacity-60",
                            )}
                        >
                            <button
                                type="button"
                                role="checkbox"
                                aria-checked={!!chosen}
                                onClick={() =>
                                    onChange(
                                        chosen
                                            ? value.filter(
                                                  (p) => p.id !== packaging.id,
                                              )
                                            : [
                                                  ...value,
                                                  {
                                                      id: packaging.id,
                                                      is_default:
                                                          value.length === 0,
                                                  },
                                              ],
                                    )
                                }
                                className="flex min-w-0 flex-1 items-center gap-3 text-left"
                            >
                                <span
                                    className={cn(
                                        "flex size-5 shrink-0 items-center justify-center rounded border",
                                        chosen &&
                                            "border-primary bg-primary text-primary-foreground",
                                    )}
                                >
                                    {chosen && (
                                        <CheckIcon className="size-3.5" />
                                    )}
                                </span>
                                {packaging.image ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={
                                            packaging.image.conversions.thumb ??
                                            packaging.image.url
                                        }
                                        alt=""
                                        className="size-9 rounded object-cover"
                                    />
                                ) : (
                                    <span className="size-9 rounded bg-muted" />
                                )}
                                <span className="flex min-w-0 flex-col">
                                    <span className="truncate text-sm font-medium">
                                        {pick(packaging.name, locale)}
                                    </span>
                                    <span className="type-meta tabular-nums">
                                        {packaging.price
                                            ? `+${formatMoney(packaging.price)}`
                                            : t("free")}
                                    </span>
                                </span>
                            </button>
                            {chosen && (
                                <DefaultToggle
                                    checked={chosen.is_default}
                                    label={t("default")}
                                    onChange={() =>
                                        onChange(
                                            value.map((p) => ({
                                                ...p,
                                                is_default:
                                                    p.id === packaging.id,
                                            })),
                                        )
                                    }
                                />
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

/** Try a choice and see what the customer will pay (what is switched off is left out, as on the site). */
function Calculator({
    draft,
    packagings,
    saleToday,
}: {
    draft: ConstructorDraft;
    packagings: Packaging[];
    saleToday: number | null;
}) {
    const t = useTranslations("productForm");
    const locale = useLocale() as ContentLocale;
    const heights = draft.stemOptions.filter((r) => r.is_active);
    const defaultPack =
        draft.packagings.find((p) => p.is_default) ?? draft.packagings[0];
    const [height, setHeight] = useState<string | null>(null);
    const [pack, setPack] = useState<number | null>(null);
    const [stems, setStems] = useState<string | null>(null);
    const option =
        heights.find((r) => r.key === height) ??
        heights.find((r) => r.is_default) ??
        heights[0];
    const packaging = packagings.find(
        (p) => p.id === (pack ?? defaultPack?.id),
    );
    const count = Number(stems ?? draft.stems.default) || 0;
    const perStem = option?.stem_price ?? 0;
    const { base, price } = constructorPrice(
        count,
        perStem,
        draft.packagings.some((p) => p.id === packaging?.id)
            ? (packaging?.price ?? 0)
            : 0,
        saleToday,
    );
    const chip = (on: boolean) =>
        cn(
            "rounded-full border bg-background px-3 py-1 text-sm",
            on && "border-primary ring-1 ring-primary",
        );

    return (
        <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4">
            <span className="flex items-center gap-2 text-sm font-medium">
                <CalculatorIcon className="size-4 text-muted-foreground" />{" "}
                {t("calculator")}
            </span>
            <div className="flex flex-wrap items-center gap-2">
                {heights.map((row) => (
                    <button
                        key={row.key}
                        type="button"
                        onClick={() => setHeight(row.key)}
                        className={chip(row.key === option?.key)}
                    >
                        {heightLabel(row.height, locale)}
                    </button>
                ))}
                <span className="mx-1 h-5 w-px bg-border" />
                {draft.stems.presets.map((n) => (
                    <button
                        key={n}
                        type="button"
                        onClick={() => setStems(String(n))}
                        className={cn(chip(count === n), "tabular-nums")}
                    >
                        {n}
                    </button>
                ))}
                <Input
                    value={stems ?? draft.stems.default}
                    onChange={(e) =>
                        setStems(e.target.value.replace(/\D/g, ""))
                    }
                    className="h-8 w-20 tabular-nums"
                    aria-label={t("stemsCount")}
                />
                {draft.packagings.length > 0 && (
                    <span className="mx-1 h-5 w-px bg-border" />
                )}
                {draft.packagings.map((choice) => {
                    const p = packagings.find((x) => x.id === choice.id);
                    return p ? (
                        <button
                            key={p.id}
                            type="button"
                            onClick={() => setPack(p.id)}
                            className={chip(p.id === packaging?.id)}
                        >
                            {pick(p.name, locale)}
                        </button>
                    ) : null;
                })}
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-2xl font-semibold tabular-nums">
                    {formatMoney(price)}
                </span>
                {saleToday && (
                    <span className="type-meta line-through tabular-nums">
                        {formatMoney(base)}
                    </span>
                )}
                <span className="type-meta">
                    {t("calculatorHint", {
                        stems: count,
                        stem: formatMoney(perStem),
                    })}
                </span>
            </div>
        </div>
    );
}

function CompactMoney({
    value,
    onChange,
    label,
}: {
    value: number | null;
    onChange: (value: number | null) => void;
    label: string;
}) {
    const [text, setText] = useState(moneyInput(value));
    return (
        <div className="relative">
            <Input
                value={text}
                inputMode="decimal"
                aria-label={label}
                placeholder="0"
                onChange={(e) => {
                    const next = e.target.value.replace(/[^\d.,]/g, "");
                    setText(next);
                    onChange(parseMoney(next));
                }}
                className="pr-7 tabular-nums"
            />
            <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-muted-foreground">
                ₼
            </span>
        </div>
    );
}

/** Sold now; off keeps the row with all it has (a height not in this week). */
function ActiveToggle({
    checked,
    onChange,
    disabled,
}: {
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
}) {
    const t = useTranslations("productForm");
    return (
        <label
            className="flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground"
            title={disabled ? t("defaultIsOn") : undefined}
        >
            <Switch
                size="sm"
                checked={checked}
                disabled={disabled}
                onCheckedChange={onChange}
            />
            {checked ? t("onSale") : t("off")}
        </label>
    );
}

function DefaultToggle({
    checked,
    onChange,
    label,
}: {
    checked: boolean;
    onChange: () => void;
    label: string;
}) {
    return (
        <button
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={onChange}
            className={cn(
                "rounded-full border px-2.5 py-1 text-xs whitespace-nowrap transition-colors",
                checked
                    ? "border-primary bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted",
            )}
        >
            {label}
        </button>
    );
}
