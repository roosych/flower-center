"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckIcon, FlowerIcon } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { FieldErrors } from "@/components/form-fields";
import { Badge } from "@/components/ui/badge";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api/client";
import type { Category, MixFlowerPreview, Packaging } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { type PackagingChoice, PackagingPicker } from "./product-constructor";

export type MixDraft = {
    min: string;
    max: string;
    kindsMax: string;
    categories: number[];
    packagings: PackagingChoice[];
};

/**
 * The mixed bouquet: how many stems in all, how many different flowers at most, which categories its flowers come
 * from (with the flowers that gives, as on the site) and the wrappings. It has no price of its own.
 */
export function MixSection({
    draft,
    onChange,
    categories,
    errors,
}: {
    draft: MixDraft;
    onChange: (draft: MixDraft) => void;
    categories: Category[];
    errors: FieldErrors;
}) {
    const t = useTranslations("productForm.mixForm");
    const locale = useLocale() as ContentLocale;
    const set = (patch: Partial<MixDraft>) => onChange({ ...draft, ...patch });
    const error = (key: string) =>
        errors[key]?.[0] ??
        Object.entries(errors).find(([field]) =>
            field.startsWith(`${key}.`),
        )?.[1]?.[0];
    const packagings = useQuery({
        queryKey: ["packagings"],
        queryFn: async () =>
            (await api<{ data: Packaging[] }>("/packagings")).data,
    });
    const ids = [...draft.categories].sort((a, b) => a - b).join(",");
    const flowers = useQuery({
        queryKey: ["products", "mix-flowers", ids],
        queryFn: async () =>
            (
                await api<{ data: MixFlowerPreview[] }>(
                    `/products/mix-flowers?categories=${ids}`,
                )
            ).data,
        enabled: ids !== "",
        placeholderData: (previous) => previous,
    });
    const top = categories.filter((c) => !c.parent_id);
    const childrenOf = (id: number) =>
        categories.filter((c) => c.parent_id === id);
    // A top category takes its subcategories with it: a ticked parent shows them ticked and not to be unticked.
    const covered = (c: Category) =>
        c.parent_id !== null && draft.categories.includes(c.parent_id);
    const toggle = (c: Category) =>
        set({
            categories: draft.categories.includes(c.id)
                ? draft.categories.filter((id) => id !== c.id)
                : [
                      ...draft.categories.filter(
                          (id) =>
                              !childrenOf(c.id).some(
                                  (child) => child.id === id,
                              ),
                      ),
                      c.id,
                  ],
        });

    const number = (
        key: "min" | "max" | "kindsMax",
        field: string,
        label: string,
        hint?: string,
        placeholder?: string,
    ) => (
        <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <Input
                inputMode="numeric"
                value={draft[key]}
                placeholder={placeholder}
                onChange={(event) =>
                    set({
                        [key]: event.target.value
                            .replace(/\D/g, "")
                            .slice(0, 4),
                    })
                }
                aria-invalid={error(field) ? true : undefined}
                className="tabular-nums"
            />
            {error(field) ? (
                <FieldError>{error(field)}</FieldError>
            ) : (
                hint && <span className="type-meta">{hint}</span>
            )}
        </label>
    );

    return (
        <div className="flex flex-col gap-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {number("min", "stems_min", t("stemsMin"))}
                {number("max", "stems_max", t("stemsMax"))}
                {number(
                    "kindsMax",
                    "mix_kinds_max",
                    t("kindsMax"),
                    t("kindsMaxHint"),
                    "—",
                )}
            </div>

            <div className="flex flex-col gap-2">
                <h3 className="text-sm font-medium">{t("categoriesTitle")}</h3>
                <p className="type-meta">{t("categoriesHint")}</p>
                {error("mix_categories") && (
                    <FieldError>{error("mix_categories")}</FieldError>
                )}
                <div className="flex flex-col gap-1.5">
                    {top.map((parent) => (
                        <div
                            key={parent.id}
                            className="flex flex-wrap items-center gap-1.5"
                        >
                            <CategoryChip
                                category={parent}
                                on={draft.categories.includes(parent.id)}
                                onClick={() => toggle(parent)}
                                locale={locale}
                            />
                            {childrenOf(parent.id).map((child) => (
                                <CategoryChip
                                    key={child.id}
                                    category={child}
                                    on={
                                        covered(child) ||
                                        draft.categories.includes(child.id)
                                    }
                                    disabled={covered(child)}
                                    onClick={() => toggle(child)}
                                    locale={locale}
                                    sub
                                />
                            ))}
                        </div>
                    ))}
                </div>
            </div>

            <div className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-4">
                {ids === "" ? (
                    <p className="type-meta">{t("chooseCategories")}</p>
                ) : !flowers.data ? (
                    <p className="type-meta">…</p>
                ) : flowers.data.length === 0 ? (
                    <p className="type-meta">{t("noFlowers")}</p>
                ) : (
                    <>
                        <span className="text-sm font-medium">
                            {t("flowersTitle", { count: flowers.data.length })}
                        </span>
                        <ul
                            className={cn(
                                "grid grid-cols-1 gap-2 sm:grid-cols-2",
                                flowers.isFetching && "opacity-60",
                            )}
                        >
                            {flowers.data.map((flower) => (
                                <li key={flower.id}>
                                    <Link
                                        href={`/products/${flower.id}`}
                                        target="_blank"
                                        className="flex items-center gap-3 rounded-lg border bg-card p-2 hover:bg-muted/50"
                                    >
                                        {flower.photo ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={flower.photo}
                                                alt=""
                                                className="size-10 shrink-0 rounded-md object-cover"
                                            />
                                        ) : (
                                            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                                <FlowerIcon className="size-4" />
                                            </span>
                                        )}
                                        <span className="flex min-w-0 flex-1 flex-col">
                                            <span className="truncate text-sm font-medium">
                                                {pick(flower.name, locale)}
                                            </span>
                                            <span
                                                className={cn(
                                                    "type-meta tabular-nums",
                                                    flower.stem_price ===
                                                        null &&
                                                        "text-destructive",
                                                )}
                                            >
                                                {flower.stem_price === null
                                                    ? t("noHeights")
                                                    : t("perStem", {
                                                          price: formatMoney(
                                                              flower.stem_price,
                                                          ),
                                                      })}
                                            </span>
                                        </span>
                                        {flower.sale_percent && (
                                            <Badge variant="danger">
                                                −{flower.sale_percent}%
                                            </Badge>
                                        )}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                        <p className="type-meta">{t("priceNote")}</p>
                    </>
                )}
            </div>

            <PackagingPicker
                value={draft.packagings}
                onChange={(packagings) => set({ packagings })}
                options={packagings.data}
                errors={errors}
            />
        </div>
    );
}

function CategoryChip({
    category,
    on,
    onClick,
    disabled,
    sub,
    locale,
}: {
    category: Category;
    on: boolean;
    onClick: () => void;
    disabled?: boolean;
    sub?: boolean;
    locale: ContentLocale;
}) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={on}
            disabled={disabled}
            onClick={onClick}
            className={cn(
                "inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-sm transition-colors disabled:cursor-default",
                on ? "border-primary bg-primary/10" : "hover:bg-muted",
                sub && "text-muted-foreground",
                sub && on && "text-foreground",
            )}
        >
            {on && <CheckIcon className="size-3.5 text-primary" />}
            {pick(category.name, locale)}
        </button>
    );
}
