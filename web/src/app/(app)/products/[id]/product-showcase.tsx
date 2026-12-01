"use client";

import { AwardIcon, ExternalLinkIcon, XIcon, EyeIcon, EyeOffIcon, MapIcon, PaletteIcon, PlusIcon, SearchIcon, SparklesIcon, StoreIcon } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { ColorSwatch, FlowerColorPicker, useFlowerColors } from "@/components/flower-color-picker";
import { type FieldErrors, SelectField, ToggleList, ToggleRow } from "@/components/form-fields";
import { SettingsSection } from "@/components/settings-section";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCan } from "@/hooks/use-can";
import type { Category, ProductAudience, Tag } from "@/lib/api/types";
import { type ContentLocale, type Translated, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { TAG_TYPES } from "../../tags/use-tags";

export type ShowcaseFlags = { is_active: boolean; is_bestseller: boolean; is_new: boolean };

/** Whether buyers see the product, its badges and who it is sold to: everything that decides if it shows at all. */
export function VisibilitySection({
    flags,
    onFlags,
    audience,
    onAudience,
    errors,
}: {
    flags: ShowcaseFlags;
    onFlags: (patch: Partial<ShowcaseFlags>) => void;
    audience: ProductAudience | null;
    onAudience?: (audience: ProductAudience) => void;
    errors: FieldErrors;
}) {
    const t = useTranslations("productForm");
    return (
        <SettingsSection icon={StoreIcon} title={t("visibilityTitle")} description={t("visibilityHint")}>
            <ToggleList className="sm:col-span-2">
                <ToggleRow
                    id="is_active"
                    icon={flags.is_active ? EyeIcon : EyeOffIcon}
                    label={t("active")}
                    description={t("activeHint")}
                    checked={flags.is_active}
                    onChange={(is_active) => onFlags({ is_active })}
                />
                <ToggleRow
                    id="is_bestseller"
                    icon={AwardIcon}
                    label={t("bestseller")}
                    description={t("bestsellerHint")}
                    checked={flags.is_bestseller}
                    onChange={(is_bestseller) => onFlags({ is_bestseller })}
                />
                <ToggleRow id="is_new" icon={SparklesIcon} label={t("isNew")} description={t("isNewHint")} checked={flags.is_new} onChange={(is_new) => onFlags({ is_new })} />
            </ToggleList>
            {audience !== null && onAudience && (
                <SelectField
                    label={t("audience")}
                    name="audience"
                    value={audience}
                    onChange={(value) => onAudience(value as ProductAudience)}
                    options={(["all", "retail", "partners"] as const).map((a) => ({ value: a, label: t(`audiences.${a}`) }))}
                    errors={errors}
                    hint={t("audienceHint")}
                    className="sm:col-span-2 sm:max-w-sm"
                />
            )}
        </SettingsSection>
    );
}

/**
 * Where the product is found: the main category (breadcrumbs, "Similar"), more categories grouped under their parents,
 * occasions and recipients — and, below, the storefront pages that follow from it.
 */
export function PlacementSection({
    categories,
    tags,
    categoryId,
    onCategory,
    extra,
    onExtra,
    tagIds,
    onTags,
    visible,
    partnersOnly = false,
    errors,
}: {
    categories: Category[];
    tags: Tag[];
    categoryId: number | null;
    onCategory: (id: number) => void;
    extra: number[];
    onExtra: (ids: number[]) => void;
    tagIds: number[];
    onTags: (ids: number[]) => void;
    /** Shown on the site: otherwise the pages are what it would be on. */
    visible: boolean;
    /**
     * Sold to partners only: not on the site, so no other categories, collections or pages; the main category stays
     * (the partners' catalogue is grouped by it). What was chosen is kept for when it goes back on the site.
     */
    partnersOnly?: boolean;
    errors: FieldErrors;
}) {
    const t = useTranslations("productForm");
    const tt = useTranslations("tags");
    const can = useCan();
    const locale = useLocale() as ContentLocale;
    const [search, setSearch] = useState("");
    const toggle = (list: number[], id: number) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

    const byPosition = (a: Category, b: Category) => a.position - b.position || a.id - b.id;
    const roots = categories.filter((c) => c.parent_id === null).sort(byPosition);
    const childrenOf = (id: number) => categories.filter((c) => c.parent_id === id).sort(byPosition);
    const needle = search.trim().toLocaleLowerCase();
    const matches = (c: Category) => !needle || [c.name.az, c.name.ru].some((s) => s?.toLocaleLowerCase().includes(needle));
    const options = roots.flatMap((root) => [root, ...childrenOf(root.id)]).map((c) => ({ value: String(c.id), label: `${c.parent_id ? "— " : ""}${pick(c.name, locale)}` }));

    const chip = (c: Category) => {
        const main = c.id === categoryId;
        return (
            <Chip key={c.id} on={main || extra.includes(c.id)} disabled={main} onClick={() => onExtra(toggle(extra, c.id))}>
                {pick(c.name, locale)}
                {main && <span className="text-xs text-muted-foreground">· {t("mainCategoryMark")}</span>}
                {!c.is_active && <EyeOffIcon className="size-3 text-muted-foreground" />}
            </Chip>
        );
    };

    return (
        <SettingsSection icon={MapIcon} title={t("showcase")} description={partnersOnly ? t("showcasePartnersHint") : t("showcaseHint")}>
            <SelectField
                label={t("category")}
                name="category_id"
                value={categoryId === null ? "" : String(categoryId)}
                onChange={(value) => {
                    const id = Number(value);
                    onCategory(id);
                    onExtra(extra.filter((x) => x !== id));
                }}
                options={options}
                placeholder={t("chooseCategory")}
                errors={errors}
                hint={partnersOnly ? t("categoryPartnersHint") : t("categoryHint")}
                className="sm:col-span-2 sm:max-w-sm"
            />

            {partnersOnly && (
                <p className="type-meta flex items-center gap-1.5 rounded-lg border bg-muted/30 p-3 sm:col-span-2">
                    <EyeOffIcon className="size-3.5 shrink-0" /> {t("partnersOnlyNote")}
                </p>
            )}
            {!partnersOnly && (
                <>
                    <Field className="sm:col-span-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <FieldLabel>{t("extraCategories")}</FieldLabel>
                            {categories.length > 12 && (
                                <div className="relative w-56">
                                    <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("searchCategories")} className="h-8 pl-8" />
                                </div>
                            )}
                        </div>
                        <div className="flex flex-col divide-y rounded-lg border">
                            {roots.map((root) => {
                                const children = childrenOf(root.id).filter(matches);
                                if (!matches(root) && children.length === 0) return null;
                                return (
                                    <div key={root.id} className="flex flex-col gap-2 p-2.5 sm:flex-row sm:items-start">
                                        <div className="shrink-0 sm:w-48">{chip(root)}</div>
                                        {children.length > 0 && <div className="flex flex-wrap gap-1.5">{children.map(chip)}</div>}
                                    </div>
                                );
                            })}
                        </div>
                        <FieldDescription>{t("extraCategoriesHint")}</FieldDescription>
                    </Field>

                    {TAG_TYPES.map((kind) => {
                        const list = tags.filter((tag) => tag.type === kind);
                        return (
                            <Field key={kind} className="sm:col-span-2">
                                <FieldLabel>{tt(`types.${kind}`)}</FieldLabel>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {list.map((tag) => (
                                        <Chip key={tag.id} on={tagIds.includes(tag.id)} onClick={() => onTags(toggle(tagIds, tag.id))}>
                                            {pick(tag.name, locale)}
                                            {!tag.is_active && <EyeOffIcon className="size-3 text-muted-foreground" />}
                                        </Chip>
                                    ))}
                                    {list.length === 0 && !can("tags.create") && <span className="type-meta">{t("noTags")}</span>}
                                    {can("tags.create") && (
                                        <Link
                                            href={`/tags/new?type=${kind}`}
                                            target="_blank"
                                            className="inline-flex items-center gap-1 rounded-full border border-dashed px-3 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                                        >
                                            <PlusIcon className="size-3.5" /> {t(`newTag.${kind}`)}
                                        </Link>
                                    )}
                                </div>
                            </Field>
                        );
                    })}

                    <Pages categories={categories} tags={tags} categoryId={categoryId} extra={extra} tagIds={tagIds} visible={visible} />
                </>
            )}
        </SettingsSection>
    );
}

/** The storefront pages the product will be listed on: a subcategory's product is also on its parent's page. */
function Pages({ categories, tags, categoryId, extra, tagIds, visible }: { categories: Category[]; tags: Tag[]; categoryId: number | null; extra: number[]; tagIds: number[]; visible: boolean }) {
    const t = useTranslations("productForm");
    const locale = useLocale() as ContentLocale;
    const find = (id: number | null) => categories.find((c) => c.id === id);
    const chosen = [categoryId, ...extra].map(find).filter((c): c is Category => !!c);
    // A parent's page lists its subcategories' products; a hidden parent hides them too.
    const pages = [...new Set(chosen.flatMap((c) => (c.parent_id ? [find(c.parent_id), c] : [c])).filter((c): c is Category => !!c))]
        .map((c) => ({
            key: `c${c.id}`,
            name: c.parent_id ? `${pick(find(c.parent_id)?.name ?? {}, locale)} › ${pick(c.name, locale)}` : pick(c.name, locale),
            url: c.urls[locale],
            hidden: !c.is_active || (c.parent_id !== null && !find(c.parent_id)?.is_active),
        }))
        .concat(tags.filter((tag) => tagIds.includes(tag.id)).map((tag) => ({ key: `t${tag.id}`, name: pick(tag.name, locale), url: tag.urls[locale], hidden: !tag.is_active })));

    return (
        <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3 sm:col-span-2">
            <span className="text-sm font-medium">{t("pagesTitle")}</span>
            {!visible && (
                <span className={cn("type-meta flex items-center gap-1.5")}>
                    {<EyeOffIcon className="size-3.5" />} {t("pagesHidden")}
                </span>
            )}
            {pages.length === 0 ? (
                <span className="type-meta">{t("pagesNone")}</span>
            ) : (
                <ul className="flex flex-col gap-1">
                    {pages.map((page) => (
                        <li key={page.key} className="flex items-center gap-2 text-sm">
                            {page.hidden ? (
                                <span className="text-muted-foreground line-through">{page.name}</span>
                            ) : (
                                <a href={page.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                                    {page.name} <ExternalLinkIcon className="size-3 text-muted-foreground" />
                                </a>
                            )}
                            {page.hidden && <span className="type-meta">{t("pageHidden")}</span>}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function Chip({ on, disabled, onClick, children }: { on: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={on}
            disabled={disabled}
            onClick={onClick}
            className={cn(
                "inline-flex items-center gap-1 rounded-full border bg-card px-3 py-1 text-sm transition-colors hover:bg-muted disabled:cursor-default",
                on && "border-primary bg-primary/10 ring-1 ring-primary",
            )}
        >
            {children}
        </button>
    );
}

/** The palette colours a bouquet comes in: what the site's colour filter finds it by and its page lists. */
export function BouquetColors({ value, onChange, errors }: { value: number[]; onChange: (ids: number[]) => void; errors: FieldErrors }) {
    const t = useTranslations("productForm");
    const locale = useLocale() as ContentLocale;
    const { data: palette } = useFlowerColors();
    const error = Object.entries(errors).find(([key]) => key.startsWith("colors"))?.[1]?.[0];
    const offered = palette?.filter((c) => c.is_active || value.includes(c.id)) ?? [];

    return (
        <SettingsSection icon={PaletteIcon} title={t("bouquetColors")} description={t("bouquetColorsHint")} className="sm:grid-cols-1">
            <div className="flex flex-wrap gap-1.5">
                {offered.map((color) => (
                    <Chip key={color.id} on={value.includes(color.id)} onClick={() => onChange(value.includes(color.id) ? value.filter((id) => id !== color.id) : [...value, color.id])}>
                        <ColorSwatch hex={color.hex} className="size-3.5" />
                        {pick(color.name, locale)}
                    </Chip>
                ))}
            </div>
            {error && <FieldError>{error}</FieldError>}
        </SettingsSection>
    );
}

/**
 * The one colour a flower sold by the stem is ("Роза красная"); picking it puts it into the name. None for what has
 * no colour to speak of (greenery). Its other colours are products of their own.
 */
export function StemColorField({ value, onChange, errors }: { value: number | null; onChange: (id: number | null, before: Translated | null, after: Translated | null) => void; errors: FieldErrors }) {
    const t = useTranslations("productForm");
    const { data: palette = [] } = useFlowerColors();
    const error = Object.entries(errors).find(([key]) => key.startsWith("colors"))?.[1]?.[0];
    const nameOf = (id: number | null) => palette.find((c) => c.id === id)?.name ?? null;

    return (
        <Field data-invalid={error ? true : undefined}>
            <FieldLabel>{t("stemColor")}</FieldLabel>
            <div className="flex items-center gap-2">
                <FlowerColorPicker value={value} colors={palette} invalid={!!error} onChange={(id) => onChange(id, nameOf(value), nameOf(id))} />
                {value !== null && (
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={t("stemColorClear")} title={t("stemColorClear")} onClick={() => onChange(null, nameOf(value), null)}>
                        <XIcon />
                    </Button>
                )}
            </div>
            {error ? <FieldError>{error}</FieldError> : <FieldDescription>{t("stemColorHint")}</FieldDescription>}
        </Field>
    );
}
