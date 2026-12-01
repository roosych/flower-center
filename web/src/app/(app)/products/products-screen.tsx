"use client";

import {
    keepPreviousData,
    useMutation,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";
import {
    ArrowUpDownIcon,
    ImageIcon,
    PackageSearchIcon,
    PencilIcon,
    PlusIcon,
    RotateCcwIcon,
    SearchXIcon,
    Trash2Icon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import {
    ClickableRow,
    EmptyRow,
    ListFrame,
    ListPagination,
    ListTable,
    ListToolbar,
    RowActions,
    SkeletonRows,
    SortableHead,
    type RowAction,
} from "@/components/data-list";
import { DeleteDialog } from "@/components/delete-dialog";
import { FilterSelect } from "@/components/filter-select";
import { PageHeader } from "@/components/page-header";
import { RequirePermission } from "@/components/require-permission";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/hooks/use-can";
import { listQuery, useListParams } from "@/hooks/use-list-params";
import { useSearchBox } from "@/hooks/use-search-box";
import { ApiError, api, type Paginated } from "@/lib/api/client";
import type { Product } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { useCategories } from "../categories/use-categories";
import { AddonOrderDialog } from "./addon-order-dialog";
import { PRODUCTS_KEY, PRODUCT_TYPES } from "./use-products";

export function ProductsScreen() {
    return (
        <RequirePermission permission="products.view">
            <Products />
        </RequirePermission>
    );
}

const DEFAULTS = {
    type: "all",
    search: "",
    category: "all",
    status: "all",
    sort: "-created_at",
};

/** Everything the shop sells: bouquets, constructors and add-ons, with price, sale and status at a glance. */
function Products() {
    const t = useTranslations("products");
    const tc = useTranslations("common");
    const can = useCan();
    const router = useRouter();
    const queryClient = useQueryClient();
    const locale = useLocale() as ContentLocale;
    const { values, page, set, setPage, reset, filtered } =
        useListParams(DEFAULTS);
    const [search, setSearch] = useSearchBox(values.search, (value) =>
        set({ search: value }),
    );
    const [removing, setRemoving] = useState<Product | null>(null);
    const [ordering, setOrdering] = useState(false);
    const categories = useCategories(can("categories.view"));

    // The mixed bouquet is one for the shop: once there, «Добавить» opens it.
    const mix = useQuery({
        queryKey: [...PRODUCTS_KEY, "the-mix"],
        queryFn: async () =>
            (
                await api<Paginated<Product>>(
                    "/products?filter[type]=mix&per_page=1",
                )
            ).data[0] ?? null,
        enabled: can("products.create"),
    });
    const query = listQuery(
        {
            type: values.type === "all" ? "" : values.type,
            search: values.search,
            category: values.category,
            is_active:
                values.status === "active"
                    ? "1"
                    : values.status === "hidden"
                      ? "0"
                      : "",
            on_sale: values.status === "sale" ? "1" : "",
            trashed: values.status === "trashed" ? "only" : "",
        },
        { sort: values.sort, page },
    );
    const { data, isLoading } = useQuery({
        queryKey: [...PRODUCTS_KEY, query],
        queryFn: () => api<Paginated<Product>>(`/products?${query}`),
        placeholderData: keepPreviousData,
    });

    const restore = useMutation({
        mutationFn: (product: Product) =>
            api(`/products/${product.id}/restore`, { method: "POST" }),
        onSuccess: () => {
            toast.success(t("restored"));
            queryClient.invalidateQueries({ queryKey: PRODUCTS_KEY });
        },
        onError: (error) =>
            toast.error(
                error instanceof ApiError
                    ? error.message
                    : tc("somethingWrong"),
            ),
    });

    const actionsFor = (product: Product): RowAction[] =>
        product.deleted_at
            ? can("products.delete")
                ? [
                      {
                          label: t("restore"),
                          icon: RotateCcwIcon,
                          onSelect: () => restore.mutate(product),
                      },
                  ]
                : []
            : [
                  {
                      label: tc("edit"),
                      icon: PencilIcon,
                      onSelect: () => router.push(`/products/${product.id}`),
                  },
                  ...(can("products.delete")
                      ? [
                            {
                                label: tc("delete"),
                                icon: Trash2Icon,
                                onSelect: () => setRemoving(product),
                                destructive: true,
                            },
                        ]
                      : []),
              ];

    const categoryOptions = (categories.data ?? []).map((c) => ({
        value: String(c.id),
        label: `${c.parent_id ? "— " : ""}${pick(c.name, locale)}`,
    }));
    const columns = 5;

    return (
        <div className="flex flex-col gap-6">
            <PageHeader
                title={t("title")}
                description={t("description")}
                actions={
                    can("products.create") && (
                        <DropdownMenu>
                            <DropdownMenuTrigger render={<Button />}>
                                <PlusIcon /> {t("add")}
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-72">
                                <DropdownMenuGroup>
                                    {PRODUCT_TYPES.map(
                                        ({ type, icon: Icon }) => (
                                            <DropdownMenuItem
                                                key={type}
                                                onClick={() =>
                                                    router.push(
                                                        type === "mix" &&
                                                            mix.data
                                                            ? `/products/${mix.data.id}`
                                                            : `/products/new?type=${type}`,
                                                    )
                                                }
                                                className="items-start py-2"
                                            >
                                                <Icon className="mt-0.5" />
                                                <span className="flex flex-col">
                                                    <span className="font-medium">
                                                        {t(
                                                            `types.${type}.label`,
                                                        )}
                                                    </span>
                                                    <span className="type-meta">
                                                        {type === "mix" &&
                                                        mix.data
                                                            ? t("mixExists")
                                                            : t(
                                                                  `types.${type}.hint`,
                                                              )}
                                                    </span>
                                                </span>
                                            </DropdownMenuItem>
                                        ),
                                    )}
                                </DropdownMenuGroup>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )
                }
            />

            <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Tabs
                        value={values.type}
                        onValueChange={(type) => set({ type: String(type) })}
                    >
                        <TabsList>
                            <TabsTrigger value="all">{t("all")}</TabsTrigger>
                            {PRODUCT_TYPES.map(({ type }) => (
                                <TabsTrigger key={type} value={type}>
                                    {t(`types.${type}.plural`)}
                                </TabsTrigger>
                            ))}
                        </TabsList>
                    </Tabs>
                    {values.type === "addon" && can("products.update") && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setOrdering(true)}
                        >
                            <ArrowUpDownIcon /> {t("addonOrder")}
                        </Button>
                    )}
                </div>

                <ListToolbar
                    search={search}
                    onSearch={setSearch}
                    placeholder={t("search")}
                    count={data && t("count", { count: data.meta.total })}
                >
                    {categories.data && values.type !== "addon" && (
                        <FilterSelect
                            label={t("category")}
                            value={values.category}
                            onChange={(category) => set({ category })}
                            className="w-52"
                            options={[
                                { value: "all", label: t("anyCategory") },
                                ...categoryOptions,
                            ]}
                        />
                    )}
                    <FilterSelect
                        label={t("status")}
                        value={values.status}
                        onChange={(status) => set({ status })}
                        className="w-44"
                        options={(
                            [
                                "all",
                                "active",
                                "hidden",
                                "sale",
                                "trashed",
                            ] as const
                        ).map((value) => ({
                            value,
                            label: t(`statuses.${value}`),
                        }))}
                    />
                    {filtered && (
                        <Button variant="ghost" onClick={reset}>
                            {tc("resetFilters")}
                        </Button>
                    )}
                </ListToolbar>

                <ListFrame>
                    <ListTable>
                        <TableHeader>
                            <TableRow className="hover:bg-transparent">
                                <SortableHead
                                    field="name"
                                    sort={values.sort}
                                    onSort={(sort) => set({ sort })}
                                >
                                    {t("product")}
                                </SortableHead>
                                <TableHead className="hidden w-48 md:table-cell">
                                    {t("category")}
                                </TableHead>
                                <SortableHead
                                    field="base_price"
                                    sort={values.sort}
                                    onSort={(sort) => set({ sort })}
                                    className="w-40 text-right"
                                >
                                    {t("price")}
                                </SortableHead>
                                <TableHead className="hidden w-44 lg:table-cell">
                                    {t("status")}
                                </TableHead>
                                <TableHead className="w-12" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading && <SkeletonRows columns={columns} />}
                            {data?.data.map((product) => (
                                <ClickableRow
                                    key={product.id}
                                    onOpen={
                                        product.deleted_at
                                            ? undefined
                                            : () =>
                                                  router.push(
                                                      `/products/${product.id}`,
                                                  )
                                    }
                                    className={
                                        product.deleted_at
                                            ? "opacity-60"
                                            : undefined
                                    }
                                >
                                    <TableCell>
                                        <span className="flex items-center gap-3">
                                            <span className="flex h-14 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground">
                                                {product.photo ? (
                                                    // eslint-disable-next-line @next/next/no-img-element
                                                    <img
                                                        src={
                                                            product.photo
                                                                .conversions
                                                                .thumb ??
                                                            product.photo.url
                                                        }
                                                        alt=""
                                                        className="size-full object-cover"
                                                    />
                                                ) : (
                                                    <ImageIcon className="size-4 opacity-50" />
                                                )}
                                            </span>
                                            <span className="flex min-w-0 flex-col">
                                                <span className="truncate font-medium">
                                                    {pick(product.name, locale)}
                                                </span>
                                                <span className="type-meta flex items-center gap-1.5">
                                                    {t(
                                                        `types.${product.type}.label`,
                                                    )}
                                                    {product.sku && (
                                                        <span className="font-mono">
                                                            · {product.sku}
                                                        </span>
                                                    )}
                                                </span>
                                            </span>
                                        </span>
                                    </TableCell>
                                    <TableCell className="hidden text-muted-foreground md:table-cell">
                                        {product.category
                                            ? pick(
                                                  product.category.name,
                                                  locale,
                                              )
                                            : "—"}
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">
                                        <span className="flex flex-col items-end">
                                            <span className="font-medium">
                                                {product.type ===
                                                    "constructor" && (
                                                    <span className="type-meta mr-1">
                                                        {t("from")}
                                                    </span>
                                                )}
                                                {formatMoney(
                                                    product.quote.price,
                                                )}
                                            </span>
                                            {product.quote.sale_percent ? (
                                                <span className="type-meta">
                                                    <span className="line-through">
                                                        {formatMoney(
                                                            product.quote.base,
                                                        )}
                                                    </span>{" "}
                                                    <span className="font-medium text-destructive">
                                                        −
                                                        {
                                                            product.quote
                                                                .sale_percent
                                                        }
                                                        %
                                                    </span>
                                                </span>
                                            ) : product.sale_percent ? (
                                                <span className="type-meta">
                                                    {t("saleScheduled", {
                                                        percent:
                                                            product.sale_percent,
                                                    })}
                                                </span>
                                            ) : null}
                                        </span>
                                    </TableCell>
                                    <TableCell className="hidden lg:table-cell">
                                        <span className="flex flex-wrap gap-1">
                                            {product.deleted_at ? (
                                                <Badge variant="danger">
                                                    {t("inTrash")}
                                                </Badge>
                                            ) : !product.is_active ? (
                                                <Badge variant="neutral">
                                                    {t("statuses.hidden")}
                                                </Badge>
                                            ) : (
                                                <Badge variant="success">
                                                    {t("statuses.active")}
                                                </Badge>
                                            )}
                                            {product.audience ===
                                                "partners" && (
                                                <Badge variant="neutral">
                                                    {t("partnersOnly")}
                                                </Badge>
                                            )}
                                            {product.is_bestseller && (
                                                <Badge variant="warning">
                                                    {t("bestseller")}
                                                </Badge>
                                            )}
                                            {product.is_new && (
                                                <Badge variant="info">
                                                    {t("new")}
                                                </Badge>
                                            )}
                                        </span>
                                    </TableCell>
                                    <TableCell
                                        onClick={(event) =>
                                            event.stopPropagation()
                                        }
                                    >
                                        <RowActions
                                            actions={actionsFor(product)}
                                        />
                                    </TableCell>
                                </ClickableRow>
                            ))}
                            {data && data.data.length === 0 && (
                                <EmptyRow
                                    columns={columns}
                                    icon={
                                        filtered
                                            ? SearchXIcon
                                            : PackageSearchIcon
                                    }
                                    title={
                                        filtered ? tc("noMatch") : t("empty")
                                    }
                                    description={
                                        filtered
                                            ? tc("noMatchText")
                                            : t("emptyText")
                                    }
                                />
                            )}
                        </TableBody>
                    </ListTable>
                    {data && (
                        <ListPagination
                            meta={data.meta}
                            onPage={setPage}
                            noun={t("noun")}
                        />
                    )}
                </ListFrame>
            </div>

            <DeleteDialog
                target={removing && `/products/${removing.id}`}
                onClose={() => setRemoving(null)}
                title={t("deleteTitle", {
                    name: removing ? pick(removing.name, locale) : "",
                })}
                description={t("deleteText")}
                invalidate={[[...PRODUCTS_KEY]]}
                success={t("deleted")}
            />
            <AddonOrderDialog open={ordering} onOpenChange={setOrdering} />
        </div>
    );
}
