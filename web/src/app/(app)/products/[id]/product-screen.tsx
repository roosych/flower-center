"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
    CherryIcon,
    CopyIcon,
    SparklesIcon,
    HandshakeIcon,
    EyeIcon,
    FileTextIcon,
    ImagesIcon,
    LayoutGridIcon,
    ListChecksIcon,
    PercentIcon,
    TriangleAlertIcon,
    WarehouseIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { DateField } from "@/components/date-field";
import {
    type FieldErrors,
    SelectField,
    TextField,
} from "@/components/form-fields";
import { MoneyField } from "@/components/money-field";
import { PageHeader } from "@/components/page-header";
import {
    PageSkeleton,
    RequirePermission,
} from "@/components/require-permission";
import { SettingsSection } from "@/components/settings-section";
import {
    ShowcaseAddressSection,
    ShowcaseSeoSections,
    type ShowcaseDraft,
    showcaseDraft,
    showcasePayload,
} from "@/components/showcase-form";
import { TranslatableField } from "@/components/translatable-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/hooks/use-can";
import { useDebounced } from "@/hooks/use-debounced";
import { useListParams } from "@/hooks/use-list-params";
import { ApiError, api } from "@/lib/api/client";
import type {
    Category,
    Product,
    ProductAttribute,
    ProductAudience,
    ProductDetail,
    ProductType,
    StockComponent,
    Tag,
} from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { useAttributes } from "../../attributes/use-attributes";
import { useCategories } from "../../categories/use-categories";
import { useTags } from "../../tags/use-tags";
import { PRODUCTS_KEY, PRODUCT_TYPES } from "../use-products";
import { type AttributeChoice, ProductAttributes } from "./product-attributes";
import {
    type ConstructorDraft,
    ConstructorSection,
    newKey,
    nameWithColor,
} from "./product-constructor";
import { type MixDraft, MixSection } from "./product-mix";
import { ProductPhotos } from "./product-photos";
import {
    BouquetColors,
    PlacementSection,
    type ShowcaseFlags,
    StemColorField,
    VisibilitySection,
} from "./product-showcase";
import { ComponentsEditor } from "./product-stock";

export function ProductScreen({ id }: { id: string }) {
    const creating = id === "new";
    return (
        <RequirePermission
            permission={creating ? "products.create" : "products.view"}
        >
            <ProductLoader id={creating ? null : Number(id)} />
        </RequirePermission>
    );
}

function ProductLoader({ id }: { id: number | null }) {
    const requested = useSearchParams().get("type");
    const product = useQuery({
        queryKey: [...PRODUCTS_KEY, id],
        queryFn: async () =>
            (await api<{ data: ProductDetail }>(`/products/${id}`)).data,
        enabled: id !== null,
    });
    const categories = useCategories();
    const tags = useTags();
    const attributes = useAttributes();
    if (
        (id !== null && !product.data) ||
        !categories.data ||
        !tags.data ||
        !attributes.data
    )
        return <PageSkeleton />;
    const type =
        product.data?.type ??
        (PRODUCT_TYPES.some((p) => p.type === requested)
            ? (requested as ProductType)
            : "bouquet");

    return (
        <ProductForm
            key={product.data?.updated_at ?? "new"}
            product={product.data ?? null}
            type={type}
            categories={categories.data}
            tags={tags.data}
            attributes={attributes.data}
        />
    );
}

const today = () => format(new Date(), "yyyy-MM-dd");

type Tab =
    "main" | "photos" | "constructor" | "mix" | "price" | "showcase" | "seo";
/** An add-on is not a page of its own: no collections, characteristics or SEO. A constructor's choices have their own tab. */
/** A product for partners only has no page on the site, so no SEO either. The mixed bouquet has no price of its own: its flowers' instead. */
const tabsFor = (type: ProductType, partnersOnly: boolean): Tab[] => {
    const tabs: Tab[] =
        type === "addon"
            ? ["main", "photos", "price"]
            : type === "mix"
              ? ["main", "photos", "mix", "showcase", "seo"]
              : type === "constructor"
                ? ["main", "photos", "constructor", "price", "showcase", "seo"]
                : ["main", "photos", "price", "showcase", "seo"];
    return partnersOnly ? tabs.filter((tab) => tab !== "seo") : tabs;
};
/** Which tab holds a field the API refused ("stem_options.0.name.az" → constructor); an add-on keeps it all on the main one. */
function tabOf(field: string, type: ProductType): Tab {
    const root = field.split(".")[0];
    if (root === "colors") return type === "constructor" ? "main" : "showcase";
    if (
        type === "mix" &&
        (["packagings", "mix_categories", "mix_kinds_max"].includes(root) ||
            root.startsWith("stems_"))
    )
        return "mix";
    if (
        ["stem_options", "packagings"].includes(root) ||
        root.startsWith("stems_")
    )
        return "constructor";
    if (
        [
            "price",
            "sale_percent",
            "sale_starts_on",
            "sale_ends_on",
            "partner_min_qty",
            "partner_qty_step",
            "components",
        ].includes(root)
    )
        return "price";
    if (["categories", "tags", "attributes"].includes(root)) return "showcase";
    if (
        type !== "addon" &&
        [
            "category_id",
            "audience",
            "is_active",
            "is_new",
            "is_bestseller",
        ].includes(root)
    )
        return "showcase";
    if (["slug", "seo", "seo_text"].includes(root)) return "seo";
    return "main";
}

function constructorDraft(product: ProductDetail | null): ConstructorDraft {
    return {
        stems: {
            min: String(product?.stems_min ?? 1),
            max: String(product?.stems_max ?? 101),
            step: String(product?.stems_step ?? 1),
            default: String(product?.stems_default ?? 25),
            presets: product?.stems_presets ?? [15, 25, 51, 101],
        },
        stemOptions: product?.stem_options.map((o) => ({
            key: String(o.id),
            id: o.id,
            height: o.height,
            stem_price: o.stem_price,
            stock_item_id: o.stock_item_id,
            is_default: o.is_default,
            is_active: o.is_active,
        })) ?? [
            {
                key: newKey(),
                height: null,
                stem_price: null,
                stock_item_id: null,
                is_default: true,
                is_active: true,
            },
        ],
        packagings: product?.packagings ?? [],
    };
}

function mixDraft(product: ProductDetail | null): MixDraft {
    return {
        min: String(product?.stems_min ?? 5),
        max: String(product?.stems_max ?? 101),
        kindsMax: product?.mix_kinds_max ? String(product.mix_kinds_max) : "",
        categories: product?.mix_categories ?? [],
        packagings: product?.packagings ?? [],
    };
}

/**
 * A product's page in the panel: what it is and where it shows, its photos, price and sale, the constructor's
 * choices, characteristics, description and SEO. Photos are added once it is saved.
 */
function ProductForm({
    product,
    type,
    categories,
    tags,
    attributes,
}: {
    product: ProductDetail | null;
    type: ProductType;
    categories: Category[];
    tags: Tag[];
    attributes: ProductAttribute[];
}) {
    const t = useTranslations("productForm");
    const ts2 = useTranslations("stock");
    const tp = useTranslations("products");
    const ts = useTranslations("showcase");
    const tc = useTranslations("common");
    const can = useCan();
    const router = useRouter();
    const queryClient = useQueryClient();
    const locale = useLocale() as ContentLocale;
    const [current, setCurrent] = useState(product);
    const [text, setText] = useState<ShowcaseDraft>(() =>
        showcaseDraft(
            product
                ? {
                      ...product,
                      icon: null,
                      show_on_home: false,
                      banner: null,
                      image: null,
                      position: 0,
                  }
                : null,
        ),
    );
    const [categoryId, setCategoryId] = useState<number | null>(
        product?.category_id ?? null,
    );
    const [extraCategories, setExtraCategories] = useState<number[]>(
        product?.categories ?? [],
    );
    const [tagIds, setTagIds] = useState<number[]>(product?.tags ?? []);
    const [sku, setSku] = useState(product?.sku ?? "");
    const [price, setPrice] = useState<number | null>(product?.price ?? null);
    const [sale, setSale] = useState({
        percent: product?.sale_percent ? String(product.sale_percent) : "",
        from: product?.sale_starts_on ?? "",
        to: product?.sale_ends_on ?? "",
    });
    const [flags, setFlags] = useState({
        is_new: product?.is_new ?? false,
        is_bestseller: product?.is_bestseller ?? false,
    });
    const [audience, setAudience] = useState<ProductAudience>(
        product?.audience ?? "all",
    );
    const [packing, setPacking] = useState({
        min: product?.partner_min_qty ? String(product.partner_min_qty) : "",
        step: product?.partner_qty_step ? String(product.partner_qty_step) : "",
    });
    const [choice, setChoice] = useState<AttributeChoice>(() =>
        Object.fromEntries(
            (product?.attributes ?? []).map((a) => [
                a.attribute_id,
                {
                    value_ids: a.value_ids,
                    number:
                        a.number === null
                            ? ""
                            : String(a.number).replace(".", ","),
                },
            ]),
        ),
    );
    const [ctor, setCtor] = useState(() => constructorDraft(product));
    const [mix, setMix] = useState(() => mixDraft(product));
    // The palette colours: a bouquet's any (on «Витрина»), a flower by the stem its one (on «Основное», put into the name).
    const [colorIds, setColorIds] = useState<number[]>(
        () => product?.colors.map((c) => c.flower_color_id) ?? [],
    );
    const [components, setComponents] = useState<StockComponent[]>(
        product?.components ?? [],
    );
    const [errors, setErrors] = useState<FieldErrors>({});
    const [confirmDelete, setConfirmDelete] = useState(false);
    const editable = can(product ? "products.update" : "products.create");
    const isConstructor = type === "constructor";
    const isMix = type === "mix";
    const changeText = (patch: Partial<ShowcaseDraft>) =>
        setText((d) => ({ ...d, ...patch }));
    const changeFlags = ({ is_active, ...rest }: Partial<ShowcaseFlags>) => {
        if (is_active !== undefined) changeText({ is_active });
        setFlags((f) => ({ ...f, ...rest }));
    };
    const partnersOnly = audience === "partners";
    const tabs = tabsFor(type, partnersOnly);
    const { values, set } = useListParams({ tab: "main", sort: "" });
    const tab = (tabs as string[]).includes(values.tab)
        ? (values.tab as Tab)
        : "main";
    const tabWithErrors = (key: Tab) =>
        Object.keys(errors).some((field) => tabOf(field, type) === key);

    const percent = Number(sale.percent) || null;
    const saleToday =
        percent &&
        (!sale.from || sale.from <= today()) &&
        (!sale.to || sale.to >= today())
            ? percent
            : null;

    const payload = () => {
        const seoAndTexts = showcasePayload(text);
        return {
            ...(product ? {} : { type }),
            name: seoAndTexts.name,
            slug: seoAndTexts.slug,
            description: seoAndTexts.description,
            seo_text: seoAndTexts.seo_text,
            seo: seoAndTexts.seo,
            is_active: text.is_active,
            ...flags,
            // The mixed bouquet is for the site only and takes its flowers' prices and sales.
            ...(isMix
                ? { audience: "retail" }
                : {
                      audience,
                      partner_min_qty:
                          audience !== "retail" && packing.min
                              ? Number(packing.min)
                              : null,
                      partner_qty_step:
                          audience !== "retail" && packing.step
                              ? Number(packing.step)
                              : null,
                      sale_percent: percent,
                      sale_starts_on: sale.from || null,
                      sale_ends_on: sale.to || null,
                      components: components.filter((c) => c.stock_item_id > 0),
                  }),
            category_id: categoryId,
            categories: extraCategories,
            tags: tagIds,
            ...(product || sku.trim() ? { sku: sku.trim() } : {}),
            attributes: attributes
                .filter(
                    (a) =>
                        (choice[a.id]?.value_ids.length ?? 0) > 0 ||
                        choice[a.id]?.number,
                )
                .map((a) => ({
                    attribute_id: a.id,
                    ...(a.type === "number"
                        ? {
                              number: Number(
                                  choice[a.id].number.replace(",", "."),
                              ),
                          }
                        : { value_ids: choice[a.id].value_ids }),
                })),
            ...(isConstructor
                ? {
                      stems_min: Number(ctor.stems.min),
                      stems_max: Number(ctor.stems.max),
                      stems_step: Number(ctor.stems.step) || 1,
                      stems_default: Number(ctor.stems.default),
                      stems_presets: ctor.stems.presets,
                      stem_options: ctor.stemOptions.map(
                          ({
                              id,
                              height,
                              stem_price,
                              stock_item_id,
                              is_default,
                              is_active,
                          }) => ({
                              id,
                              height,
                              stem_price,
                              stock_item_id,
                              is_default,
                              is_active,
                          }),
                      ),
                      packagings: ctor.packagings,
                  }
                : isMix
                  ? {
                        stems_min: Number(mix.min),
                        stems_max: Number(mix.max),
                        mix_kinds_max: Number(mix.kindsMax) || null,
                        mix_categories: mix.categories,
                        packagings: mix.packagings,
                    }
                  : { price }),
            ...(type === "addon" || isMix
                ? {}
                : {
                      colors: colorIds.map((flower_color_id) => ({
                          flower_color_id,
                      })),
                  }),
        };
    };

    const save = useMutation({
        mutationFn: () =>
            api<{ data: ProductDetail }>(
                product ? `/products/${product.id}` : "/products",
                {
                    method: product ? "PATCH" : "POST",
                    body: JSON.stringify(payload()),
                },
            ),
        onSuccess: ({ data }) => {
            queryClient.invalidateQueries({ queryKey: PRODUCTS_KEY });
            queryClient.setQueryData([...PRODUCTS_KEY, data.id], data);
            if (product) toast.success(ts("saved"));
            else {
                toast.success(t("created"));
                router.replace(`/products/${data.id}?tab=photos`);
            }
        },
        onError: (error) => {
            if (error instanceof ApiError && Object.keys(error.errors).length) {
                setErrors(error.errors);
                toast.error(ts("fixErrors"));
                const first = tabs.find((key) =>
                    Object.keys(error.errors).some(
                        (field) => tabOf(field, type) === key,
                    ),
                );
                if (first && first !== tab) set({ tab: first });
            } else
                toast.error(
                    error instanceof ApiError
                        ? error.message
                        : tc("somethingWrong"),
                );
        },
    });

    const copy = useMutation({
        mutationFn: () =>
            api<{ data: ProductDetail }>(`/products/${product!.id}/copy`, {
                method: "POST",
            }),
        onSuccess: ({ data }) => {
            queryClient.invalidateQueries({ queryKey: PRODUCTS_KEY });
            toast.success(t("copied"));
            router.push(`/products/${data.id}`);
        },
        onError: (error) =>
            toast.error(
                error instanceof ApiError
                    ? error.message
                    : tc("somethingWrong"),
            ),
    });

    const remove = useMutation({
        mutationFn: () => api(`/products/${product!.id}`, { method: "DELETE" }),
        onSuccess: () => {
            toast.success(tp("deleted"));
            queryClient.invalidateQueries({ queryKey: PRODUCTS_KEY });
            router.replace("/products");
        },
        onError: (error) =>
            toast.error(
                error instanceof ApiError
                    ? error.message
                    : tc("somethingWrong"),
            ),
    });

    const submit = editable && (
        <Button type="submit" disabled={save.isPending}>
            {save.isPending
                ? tc("saving")
                : product
                  ? tc("save")
                  : ts("create")}
        </Button>
    );
    const categoryOptions = categories.map((c) => ({
        value: String(c.id),
        label: `${c.parent_id ? "— " : ""}${pick(c.name, locale)}`,
    }));

    return (
        <form
            className="mx-auto flex w-full max-w-4xl flex-col gap-6"
            onSubmit={(event) => {
                event.preventDefault();
                setErrors({});
                save.mutate();
            }}
        >
            <PageHeader
                back={{ href: "/products", label: tp("title") }}
                title={product ? pick(product.name, locale) : t(`new.${type}`)}
                meta={
                    <>
                        <Badge variant="neutral">
                            {tp(`types.${type}.label`)}
                        </Badge>
                        {product && !product.is_active && (
                            <Badge variant="neutral">
                                {tp("statuses.hidden")}
                            </Badge>
                        )}
                        {product?.quote.sale_percent && (
                            <Badge variant="danger">
                                −{product.quote.sale_percent}%
                            </Badge>
                        )}
                        {product && product.audience !== "all" && (
                            <Badge variant="info">
                                {t(`audiences.${product.audience}`)}
                            </Badge>
                        )}
                    </>
                }
                actions={
                    <>
                        {product && !isMix && can("products.create") && (
                            <Button
                                type="button"
                                variant="outline"
                                disabled={copy.isPending}
                                onClick={() => copy.mutate()}
                            >
                                <CopyIcon /> {t("copy")}
                            </Button>
                        )}
                        {product?.is_active &&
                            type !== "addon" &&
                            product.audience !== "partners" && (
                                <Button
                                    variant="outline"
                                    nativeButton={false}
                                    render={
                                        <a
                                            href={product.urls[locale]}
                                            target="_blank"
                                            rel="noreferrer"
                                        />
                                    }
                                >
                                    <EyeIcon /> {ts("openOnSite")}
                                </Button>
                            )}
                        {submit}
                    </>
                }
            >
                <Tabs
                    value={tab}
                    onValueChange={(next) => set({ tab: String(next) })}
                >
                    <TabsList>
                        {tabs.map((key) => (
                            <TabsTrigger key={key} value={key}>
                                {t(`tabs.${key}`)}
                                {key === "photos" &&
                                    !!current?.photos.length && (
                                        <span className="text-muted-foreground tabular-nums">
                                            {current.photos.length}
                                        </span>
                                    )}
                                {tabWithErrors(key) && (
                                    <span
                                        aria-hidden
                                        className="size-1.5 rounded-full bg-destructive"
                                    />
                                )}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
            </PageHeader>

            <fieldset disabled={!editable} className="contents">
                {tab === "main" && (
                    <>
                        <SettingsSection
                            icon={LayoutGridIcon}
                            title={t("main")}
                            description={t(`mainHint.${type}`)}
                        >
                            <TranslatableField
                                label={t("name")}
                                name="name"
                                value={text.name}
                                onChange={(name) => changeText({ name })}
                                errors={errors}
                                required
                                maxLength={150}
                                placeholder={t(`namePlaceholder.${type}`)}
                                hint={t(`nameHint.${type}`)}
                                className="sm:col-span-2"
                            />
                            {!product && <SimilarProducts name={text.name} />}
                            {isConstructor && (
                                <StemColorField
                                    value={colorIds[0] ?? null}
                                    onChange={(id, before, after) => {
                                        setColorIds(id === null ? [] : [id]);
                                        changeText({
                                            name: nameWithColor(
                                                text.name,
                                                before,
                                                after,
                                            ),
                                        });
                                    }}
                                    errors={errors}
                                />
                            )}
                            {type === "addon" && (
                                <SelectField
                                    label={
                                        type === "addon"
                                            ? t("categoryOptional")
                                            : t("category")
                                    }
                                    name="category_id"
                                    value={
                                        categoryId === null
                                            ? type === "addon"
                                                ? "none"
                                                : ""
                                            : String(categoryId)
                                    }
                                    onChange={(value) =>
                                        setCategoryId(
                                            value === "none"
                                                ? null
                                                : Number(value),
                                        )
                                    }
                                    options={[
                                        ...(type === "addon"
                                            ? [
                                                  {
                                                      value: "none",
                                                      label: t("noCategory"),
                                                  },
                                              ]
                                            : []),
                                        ...categoryOptions,
                                    ]}
                                    placeholder={t("chooseCategory")}
                                    errors={errors}
                                    hint={t("categoryHint")}
                                />
                            )}
                            <TextField
                                label={t("sku")}
                                name="sku"
                                value={sku}
                                onChange={setSku}
                                errors={errors}
                                placeholder={product ? undefined : t("skuAuto")}
                                hint={product ? t("skuHint") : t("skuAutoHint")}
                                maxLength={40}
                                inputClassName="font-mono"
                            />
                        </SettingsSection>
                        {type === "addon" && (
                            <VisibilitySection
                                flags={{ is_active: text.is_active, ...flags }}
                                onFlags={changeFlags}
                                audience={null}
                                errors={errors}
                            />
                        )}

                        <SettingsSection
                            icon={FileTextIcon}
                            title={t("description")}
                            description={t(`descriptionHint.${type}`)}
                            className="sm:grid-cols-1"
                        >
                            <TranslatableField
                                label={t("descriptionField")}
                                name="description"
                                value={text.description}
                                onChange={(description) =>
                                    changeText({ description })
                                }
                                errors={errors}
                                multiline
                                rows={6}
                                maxLength={5000}
                                placeholder={t(
                                    `descriptionPlaceholder.${type}`,
                                )}
                            />
                        </SettingsSection>
                    </>
                )}

                {tab === "photos" && (
                    <SettingsSection
                        icon={ImagesIcon}
                        title={t("photos")}
                        description={t("photosSectionHint")}
                        className="sm:grid-cols-1"
                    >
                        {current ? (
                            <ProductPhotos
                                product={current}
                                editable={editable}
                                onChange={(next) => {
                                    setCurrent(next);
                                    queryClient.invalidateQueries({
                                        queryKey: PRODUCTS_KEY,
                                        exact: false,
                                        refetchType: "none",
                                    });
                                }}
                            />
                        ) : (
                            <p className="type-meta rounded-lg border border-dashed p-3">
                                {t("photosAfterSave")}
                            </p>
                        )}
                    </SettingsSection>
                )}

                {tab === "constructor" && (
                    <SettingsSection
                        icon={CherryIcon}
                        title={t("constructor")}
                        description={t("constructorHint")}
                        className="sm:grid-cols-1"
                    >
                        <ConstructorSection
                            draft={ctor}
                            onChange={setCtor}
                            saleToday={saleToday}
                            errors={errors}
                        />
                    </SettingsSection>
                )}

                {tab === "mix" && (
                    <SettingsSection
                        icon={SparklesIcon}
                        title={t("mixForm.title")}
                        description={t("mixForm.hint")}
                        className="sm:grid-cols-1"
                    >
                        <MixSection
                            draft={mix}
                            onChange={setMix}
                            categories={categories}
                            errors={errors}
                        />
                    </SettingsSection>
                )}

                {tab === "price" && (
                    <>
                        <SettingsSection
                            icon={PercentIcon}
                            title={
                                isConstructor ? t("saleTitle") : t("priceTitle")
                            }
                            description={
                                isConstructor
                                    ? t("saleHintConstructor")
                                    : t("priceHint")
                            }
                        >
                            {!isConstructor && (
                                <MoneyField
                                    label={t("price")}
                                    name="price"
                                    value={price}
                                    onChange={setPrice}
                                    errors={errors}
                                    placeholder={t("pricePlaceholder")}
                                />
                            )}
                            <TextField
                                label={t("salePercent")}
                                name="sale_percent"
                                value={sale.percent}
                                onChange={(value) =>
                                    setSale((s) => ({
                                        ...s,
                                        percent: value
                                            .replace(/\D/g, "")
                                            .slice(0, 2),
                                    }))
                                }
                                errors={errors}
                                suffix="%"
                                inputMode="numeric"
                                placeholder="—"
                                hint={t("salePercentHint")}
                                className={
                                    isConstructor
                                        ? "sm:col-span-2 sm:max-w-xs"
                                        : undefined
                                }
                            />
                            {percent && (
                                <>
                                    <DateField
                                        label={t("saleFrom")}
                                        name="sale_starts_on"
                                        value={sale.from}
                                        onChange={(from) =>
                                            setSale((s) => ({ ...s, from }))
                                        }
                                        errors={errors}
                                        hint={t("saleFromHint")}
                                    />
                                    <DateField
                                        label={t("saleTo")}
                                        name="sale_ends_on"
                                        value={sale.to}
                                        onChange={(to) =>
                                            setSale((s) => ({ ...s, to }))
                                        }
                                        errors={errors}
                                        hint={t("saleToHint")}
                                    />
                                </>
                            )}
                            {!isConstructor && price !== null && (
                                <SalePreview
                                    price={price}
                                    percent={percent}
                                    active={!!saleToday}
                                    className="sm:col-span-2"
                                />
                            )}
                        </SettingsSection>

                        {type !== "addon" && (
                            <SettingsSection
                                icon={HandshakeIcon}
                                title={t("wholesaleTitle")}
                                description={t("wholesaleHint")}
                            >
                                {audience === "retail" ? (
                                    <p className="type-meta sm:col-span-2">
                                        {t("wholesaleRetailOnly")}
                                    </p>
                                ) : (
                                    <>
                                        <TextField
                                            label={t("partnerMinQty")}
                                            name="partner_min_qty"
                                            value={packing.min}
                                            onChange={(value) =>
                                                setPacking((p) => ({
                                                    ...p,
                                                    min: value
                                                        .replace(/\D/g, "")
                                                        .slice(0, 4),
                                                }))
                                            }
                                            errors={errors}
                                            inputMode="numeric"
                                            placeholder="1"
                                            hint={
                                                isConstructor
                                                    ? t(
                                                          "partnerMinQtyHintConstructor",
                                                      )
                                                    : t("partnerMinQtyHint")
                                            }
                                        />
                                        <TextField
                                            label={t("partnerQtyStep")}
                                            name="partner_qty_step"
                                            value={packing.step}
                                            onChange={(value) =>
                                                setPacking((p) => ({
                                                    ...p,
                                                    step: value
                                                        .replace(/\D/g, "")
                                                        .slice(0, 4),
                                                }))
                                            }
                                            errors={errors}
                                            inputMode="numeric"
                                            placeholder="1"
                                            hint={t("partnerQtyStepHint")}
                                        />
                                    </>
                                )}
                            </SettingsSection>
                        )}

                        <SettingsSection
                            icon={WarehouseIcon}
                            title={ts2("composition")}
                            description={
                                isConstructor
                                    ? ts2("compositionHintConstructor")
                                    : ts2("compositionHint")
                            }
                            className="sm:grid-cols-1"
                        >
                            <ComponentsEditor
                                value={components}
                                onChange={setComponents}
                                errors={errors}
                                showEnough={!isConstructor}
                            />
                        </SettingsSection>
                    </>
                )}

                {tab === "showcase" && (
                    <>
                        <VisibilitySection
                            flags={{ is_active: text.is_active, ...flags }}
                            onFlags={changeFlags}
                            audience={isMix ? null : audience}
                            onAudience={setAudience}
                            errors={errors}
                        />
                        {isMix && (
                            <p className="type-meta -mt-3 px-1">
                                {t("mixOnlySite")}
                            </p>
                        )}
                        <PlacementSection
                            categories={categories}
                            tags={tags}
                            categoryId={categoryId}
                            onCategory={setCategoryId}
                            extra={extraCategories}
                            onExtra={setExtraCategories}
                            tagIds={tagIds}
                            onTags={setTagIds}
                            visible={text.is_active}
                            partnersOnly={partnersOnly}
                            errors={errors}
                        />
                        {type === "bouquet" && (
                            <BouquetColors
                                value={colorIds}
                                onChange={setColorIds}
                                errors={errors}
                            />
                        )}
                        <SettingsSection
                            icon={ListChecksIcon}
                            title={t("characteristics")}
                            description={t("characteristicsHint")}
                            className="sm:grid-cols-1"
                        >
                            <ProductAttributes
                                attributes={attributes}
                                value={choice}
                                onChange={setChoice}
                                errors={errors}
                            />
                        </SettingsSection>
                    </>
                )}

                {tab === "seo" && (
                    <>
                        <ShowcaseAddressSection
                            section="product"
                            draft={text}
                            original={product?.slug}
                            onChange={changeText}
                            errors={errors}
                        />
                        <ShowcaseSeoSections
                            draft={text}
                            onChange={changeText}
                            errors={errors}
                            urls={product?.urls}
                        />
                    </>
                )}
            </fieldset>

            <div className="flex items-center justify-end gap-2">
                {product && can("products.delete") && (
                    <>
                        <Button
                            type="button"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => setConfirmDelete(true)}
                        >
                            {tc("delete")}
                        </Button>
                        <ConfirmDelete
                            open={confirmDelete}
                            onOpenChange={setConfirmDelete}
                            title={tp("deleteTitle", {
                                name: pick(product.name, locale),
                            })}
                            description={tp("deleteText")}
                            pending={remove.isPending}
                            onConfirm={() => remove.mutate()}
                        />
                    </>
                )}
                {submit}
            </div>
        </form>
    );
}

/** While a new product is named: those already there by that name, so the same one is not made twice. */
function SimilarProducts({
    name,
}: {
    name: Partial<Record<"az" | "ru", string>>;
}) {
    const t = useTranslations("productForm");
    const tp = useTranslations("products");
    const locale = useLocale() as ContentLocale;
    const search = useDebounced(
        [name.az, name.ru]
            .map((v) => v?.trim() ?? "")
            .sort((a, b) => b.length - a.length)[0] ?? "",
    );
    const { data } = useQuery({
        queryKey: [...PRODUCTS_KEY, "similar", search],
        queryFn: async () =>
            (
                await api<{ data: Product[] }>(
                    `/products?filter[search]=${encodeURIComponent(search)}&per_page=5`,
                )
            ).data,
        enabled: search.length >= 3,
        staleTime: 30_000,
    });
    if (search.length < 3 || !data?.length) return null;

    return (
        <Alert variant="warning" className="sm:col-span-2">
            <TriangleAlertIcon />
            <AlertTitle>{t("similarTitle")}</AlertTitle>
            <AlertDescription>
                <ul className="flex flex-col gap-1">
                    {data.map((p) => (
                        <li
                            key={p.id}
                            className="flex flex-wrap items-center gap-2"
                        >
                            <Link
                                href={`/products/${p.id}`}
                                target="_blank"
                                className="font-medium underline underline-offset-2"
                            >
                                {pick(p.name, locale)}
                            </Link>
                            <span className="font-mono text-xs">{p.sku}</span>
                            <span className="text-xs">
                                · {tp(`types.${p.type}.label`)}
                            </span>
                            {!p.is_active && (
                                <span className="text-xs">
                                    · {tp("statuses.hidden")}
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
                <span>{t("similarHint")}</span>
            </AlertDescription>
        </Alert>
    );
}

/** "120 ₼ → 102 ₼ (−15%)": what the storefront shows, now or when the sale starts. */
function SalePreview({
    price,
    percent,
    active,
    className,
}: {
    price: number;
    percent: number | null;
    active: boolean;
    className?: string;
}) {
    const t = useTranslations("productForm");
    if (!percent) return null;
    const after = Math.round((price * (100 - percent)) / 100 / 100) * 100;

    return (
        <div
            className={cn(
                "flex flex-wrap items-baseline gap-2 rounded-lg border bg-muted/30 p-3",
                className,
            )}
        >
            <span className="type-meta">
                {active ? t("salePreviewNow") : t("salePreviewLater")}
            </span>
            <span className="text-muted-foreground line-through tabular-nums">
                {formatMoney(price)}
            </span>
            <span className="text-lg font-semibold tabular-nums">
                {formatMoney(after)}
            </span>
            <Badge variant="danger">−{percent}%</Badge>
            <span className="type-meta">{t("saleRounding")}</span>
        </div>
    );
}
