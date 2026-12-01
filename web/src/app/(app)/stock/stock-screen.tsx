"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArchiveIcon, ClipboardCheckIcon, FileTextIcon, PackageIcon, PackageMinusIcon, PackagePlusIcon, PlusIcon, SearchXIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ClickableRow, EmptyRow, ListFrame, ListPagination, ListTable, ListToolbar, SkeletonRows, SortableHead } from "@/components/data-list";
import { DateRangeFilter } from "@/components/date-range-filter";
import { FilterSelect } from "@/components/filter-select";
import { PageHeader } from "@/components/page-header";
import { RequirePermission } from "@/components/require-permission";
import { STOCK_KEY, useUnit } from "@/components/stock-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/hooks/use-can";
import { listQuery, useListParams } from "@/hooks/use-list-params";
import { useSearchBox } from "@/hooks/use-search-box";
import { api, type Paginated } from "@/lib/api/client";
import type { StockDocument, StockDocumentType, StockItem } from "@/lib/api/types";
import { date } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { STOCK_KINDS, StockItemDialog } from "./stock-item-dialog";

const ITEMS = { search: "", kind: "all", status: "active", low: "" };
const DOCUMENTS = { type: "all", from: "", to: "" };
export const DOCUMENT_ICON: Record<StockDocumentType, typeof PackagePlusIcon> = { receipt: PackagePlusIcon, write_off: PackageMinusIcon, count: ClipboardCheckIcon };
export const DOCUMENT_TONE = { receipt: "success", write_off: "danger", count: "info" } as const;

export function StockScreen() {
    return (
        <RequirePermission permission="stock.view">
            <Stock />
        </RequirePermission>
    );
}

/** The stock: what is on hand, reserved and left (Остатки), and the receipts, write-offs and counts (Документы). */
function Stock() {
    const t = useTranslations("stock");
    const can = useCan();
    const params = useListParams({ view: "items", ...ITEMS, ...DOCUMENTS, sort: "" });
    const view = params.values.view === "documents" ? "documents" : "items";
    const manage = can("stock.manage");

    return (
        <div className="flex flex-col gap-6">
            <PageHeader
                title={t("title")}
                description={t("description")}
                actions={
                    manage && (
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" nativeButton={false} render={<Link href="/stock/documents/new?type=count" />}>
                                <ClipboardCheckIcon /> {t("types.count")}
                            </Button>
                            <Button variant="outline" nativeButton={false} render={<Link href="/stock/documents/new?type=write_off" />}>
                                <PackageMinusIcon /> {t("types.write_off")}
                            </Button>
                            <Button nativeButton={false} render={<Link href="/stock/documents/new?type=receipt" />}>
                                <PackagePlusIcon /> {t("types.receipt")}
                            </Button>
                        </div>
                    )
                }
            >
                <Tabs value={view} onValueChange={(next) => params.set({ view: String(next), sort: "" })}>
                    <TabsList>
                        <TabsTrigger value="items">
                            <PackageIcon /> {t("itemsTab")}
                        </TabsTrigger>
                        <TabsTrigger value="documents">
                            <FileTextIcon /> {t("documentsTab")}
                        </TabsTrigger>
                    </TabsList>
                </Tabs>
            </PageHeader>

            {view === "items" ? <Items params={params} manage={manage} /> : <Documents params={params} />}
        </div>
    );
}

type Params = ReturnType<typeof useListParams<typeof ITEMS & typeof DOCUMENTS & { view: string }>>;

function Items({ params, manage }: { params: Params; manage: boolean }) {
    const t = useTranslations("stock");
    const tc = useTranslations("common");
    const router = useRouter();
    const unit = useUnit();
    const { values, set, page, setPage } = params;
    const [adding, setAdding] = useState(false);
    const [search, setSearch] = useSearchBox(values.search, (value) => set({ search: value }));
    const query = listQuery({ search: values.search, kind: values.kind, status: values.status, low: values.low }, { sort: values.sort || "name", page });
    const { data, isLoading } = useQuery({
        queryKey: [...STOCK_KEY, "items", query],
        queryFn: () => api<Paginated<StockItem> & { meta: { low: number } }>(`/stock/items?${query}`),
        placeholderData: keepPreviousData,
    });
    const filtered = (Object.keys(ITEMS) as (keyof typeof ITEMS)[]).some((key) => values[key] !== ITEMS[key]);
    const columns = 6;
    const low = data?.meta.low ?? 0;

    return (
        <div className="flex flex-col gap-3">
            <ListToolbar
                search={search}
                onSearch={setSearch}
                placeholder={t("searchItems")}
                count={data && t("itemsCount", { count: data.meta.total })}
                actions={
                    manage && (
                        <Button variant="outline" onClick={() => setAdding(true)}>
                            <PlusIcon /> {t("addItem")}
                        </Button>
                    )
                }
            >
                <FilterSelect
                    label={t("kind")}
                    value={values.kind}
                    onChange={(kind) => set({ kind })}
                    options={[{ value: "all", label: t("anyKind") }, ...STOCK_KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) }))]}
                />
                <FilterSelect
                    label={t("status")}
                    value={values.status}
                    onChange={(status) => set({ status })}
                    options={[
                        { value: "active", label: t("statusActive") },
                        { value: "hidden", label: t("statusHidden") },
                        { value: "any", label: t("statusAny") },
                    ]}
                />
                {(low > 0 || values.low) && (
                    <Button variant={values.low ? "secondary" : "outline"} aria-pressed={!!values.low} onClick={() => set({ low: values.low ? "" : "1" })}>
                        <TriangleAlertIcon className="text-status-warning-foreground" /> {t("lowFilter", { count: low })}
                    </Button>
                )}
                {filtered && (
                    <Button variant="ghost" onClick={() => set({ ...ITEMS })}>
                        {tc("resetFilters")}
                    </Button>
                )}
            </ListToolbar>

            <ListFrame>
                <ListTable>
                    <TableHeader>
                        <tr>
                            <SortableHead field="name" sort={values.sort || "name"} onSort={(sort) => set({ sort })}>
                                {t("item")}
                            </SortableHead>
                            <TableHead className="w-36">{t("kind")}</TableHead>
                            <SortableHead field="on_hand" sort={values.sort || "name"} onSort={(sort) => set({ sort })} className="w-32 text-right">
                                {t("onHand")}
                            </SortableHead>
                            <TableHead className="w-28 text-right">{t("reserved")}</TableHead>
                            <SortableHead field="available" sort={values.sort || "name"} onSort={(sort) => set({ sort })} className="w-32 text-right">
                                {t("available")}
                            </SortableHead>
                            <TableHead className="w-28 text-right">{t("cost")}</TableHead>
                        </tr>
                    </TableHeader>
                    <TableBody>
                        {isLoading && <SkeletonRows columns={columns} />}
                        {data?.data.map((item) => (
                            <ClickableRow key={item.id} onOpen={() => router.push(`/stock/${item.id}`)}>
                                <TableCell>
                                    <span className="flex items-center gap-2">
                                        <span className="font-medium">{item.name}</span>
                                        {!item.is_active && (
                                            <Badge variant="neutral">
                                                <ArchiveIcon /> {t("hidden")}
                                            </Badge>
                                        )}
                                    </span>
                                    {item.sku && <span className="type-meta font-mono">{item.sku}</span>}
                                </TableCell>
                                <TableCell className="text-sm">{t(`kinds.${item.kind}`)}</TableCell>
                                <TableCell className="text-right tabular-nums">{unit(item.on_hand, item.unit)}</TableCell>
                                <TableCell className="text-right text-muted-foreground tabular-nums">{item.reserved ? unit(item.reserved, item.unit) : "—"}</TableCell>
                                <TableCell className="text-right">
                                    <Available item={item} />
                                </TableCell>
                                <TableCell className="text-right text-muted-foreground tabular-nums">{item.cost != null ? formatMoney(item.cost) : "—"}</TableCell>
                            </ClickableRow>
                        ))}
                        {data && data.data.length === 0 && (
                            <EmptyRow
                                columns={columns}
                                icon={filtered ? SearchXIcon : PackageIcon}
                                title={filtered ? tc("noMatch") : t("emptyItems")}
                                description={filtered ? tc("noMatchText") : t("emptyItemsText")}
                            />
                        )}
                    </TableBody>
                </ListTable>
                {data && <ListPagination meta={data.meta} onPage={setPage} noun={t("itemsNoun")} />}
            </ListFrame>

            {adding && <StockItemDialog item={null} editable onClose={() => setAdding(false)} onSaved={(item) => router.push(`/stock/${item.id}`)} />}
        </div>
    );
}

/** What is left to sell: red below zero (orders want more than there is), amber at the warning level. */
export function Available({ item, className }: { item: Pick<StockItem, "available" | "unit" | "low">; className?: string }) {
    const unit = useUnit();
    return (
        <span className={cn("inline-flex items-center gap-1 font-semibold tabular-nums", item.available < 0 ? "text-destructive" : item.low ? "text-status-warning-foreground" : "", className)}>
            {(item.available < 0 || item.low) && <TriangleAlertIcon className="size-3.5" />}
            {unit(item.available, item.unit)}
        </span>
    );
}

function Documents({ params }: { params: Params }) {
    const t = useTranslations("stock");
    const tc = useTranslations("common");
    const router = useRouter();
    const { values, set, page, setPage } = params;
    const query = listQuery({ type: values.type, from: values.from, to: values.to }, { page });
    const { data, isLoading } = useQuery({
        queryKey: [...STOCK_KEY, "documents", query],
        queryFn: () => api<Paginated<StockDocument>>(`/stock/documents?${query}`),
        placeholderData: keepPreviousData,
    });
    const filtered = (Object.keys(DOCUMENTS) as (keyof typeof DOCUMENTS)[]).some((key) => values[key] !== DOCUMENTS[key]);
    const columns = 6;

    return (
        <div className="flex flex-col gap-3">
            <ListToolbar count={data && t("documentsCount", { count: data.meta.total })}>
                <FilterSelect
                    label={t("type")}
                    value={values.type}
                    onChange={(type) => set({ type })}
                    options={[{ value: "all", label: t("anyType") }, ...(["receipt", "write_off", "count"] as const).map((k) => ({ value: k, label: t(`types.${k}`) }))]}
                />
                <DateRangeFilter from={values.from} to={values.to} onChange={(range) => set(range)} />
                {filtered && (
                    <Button variant="ghost" onClick={() => set({ ...DOCUMENTS })}>
                        {tc("resetFilters")}
                    </Button>
                )}
            </ListToolbar>

            <ListFrame>
                <ListTable>
                    <TableHeader>
                        <tr>
                            <TableHead className="w-44">{t("document")}</TableHead>
                            <TableHead className="w-28">{t("date")}</TableHead>
                            <TableHead>{t("details")}</TableHead>
                            <TableHead className="w-28 text-right">{t("linesCount")}</TableHead>
                            <TableHead className="w-28 text-right">{t("sum")}</TableHead>
                            <TableHead className="w-40">{t("by")}</TableHead>
                        </tr>
                    </TableHeader>
                    <TableBody>
                        {isLoading && <SkeletonRows columns={columns} />}
                        {data?.data.map((doc) => {
                            const Icon = DOCUMENT_ICON[doc.type];
                            return (
                                <ClickableRow key={doc.id} onOpen={() => router.push(`/stock/documents/${doc.id}`)}>
                                    <TableCell>
                                        <Badge variant={DOCUMENT_TONE[doc.type]}>
                                            <Icon /> {t(`types.${doc.type}`)} №{doc.id}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="tabular-nums">{date(doc.date)}</TableCell>
                                    <TableCell className="max-w-80 truncate text-sm">
                                        <DocumentDetails doc={doc} />
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">
                                        {doc.lines_count}
                                        <span className="type-meta"> · {doc.quantity?.toLocaleString("ru-RU")}</span>
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">{doc.total_cost != null ? formatMoney(doc.total_cost) : "—"}</TableCell>
                                    <TableCell className="text-sm text-muted-foreground">{doc.user?.name ?? "—"}</TableCell>
                                </ClickableRow>
                            );
                        })}
                        {data && data.data.length === 0 && (
                            <EmptyRow
                                columns={columns}
                                icon={filtered ? SearchXIcon : FileTextIcon}
                                title={filtered ? tc("noMatch") : t("emptyDocuments")}
                                description={filtered ? tc("noMatchText") : t("emptyDocumentsText")}
                            />
                        )}
                    </TableBody>
                </ListTable>
                {data && <ListPagination meta={data.meta} onPage={setPage} noun={t("documentsNoun")} />}
            </ListFrame>
        </div>
    );
}

/** "Покупка · Holland Flowers", "Завяли", the note. */
export function DocumentDetails({ doc, empty = "—" }: { doc: Pick<StockDocument, "type" | "source" | "supplier" | "reason" | "note">; empty?: React.ReactNode }) {
    const t = useTranslations("stock");
    const parts = [doc.source && t(`sources.${doc.source}`), doc.supplier, doc.reason && t(`reasons.${doc.reason}`), doc.note].filter(Boolean);
    return <>{parts.length ? parts.join(" · ") : empty}</>;
}
