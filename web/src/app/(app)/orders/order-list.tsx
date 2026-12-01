"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ClipboardListIcon, SearchXIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ClickableRow, EmptyRow, ListFrame, ListPagination, ListTable, ListToolbar, SkeletonRows, SortableHead } from "@/components/data-list";
import { DateRangeFilter } from "@/components/date-range-filter";
import { FilterSelect } from "@/components/filter-select";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { listQuery } from "@/hooks/use-list-params";
import { useSearchBox } from "@/hooks/use-search-box";
import { api, type Paginated } from "@/lib/api/client";
import type { Order } from "@/lib/api/types";
import { date } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { type ContentLocale } from "@/lib/translations";
import { PaymentBadge, SlotLabel, StatusBadge, WholesaleMark, lineText, recipientOf } from "./order-bits";
import { ORDERS_KEY, ORDER_SOURCES, ORDER_STATUSES } from "./use-orders";

export const LIST_DEFAULTS = {
    search: "",
    status: "all",
    source: "all",
    payment: "all",
    from: "",
    to: "",
    kind: "all",
};

type Values = typeof LIST_DEFAULTS & {
    sort: string;
    view: string;
    date: string;
};

/** Every order, to find one: by number, name or phone, status, source, payment and delivery days. */
export function OrderList({ values, page, set, setPage }: { values: Values; page: number; set: (changes: Partial<Values>) => void; setPage: (page: number) => void }) {
    const t = useTranslations("orders");
    const tc = useTranslations("common");
    const router = useRouter();
    const locale = useLocale() as ContentLocale;
    const [search, setSearch] = useSearchBox(values.search, (value) => set({ search: value }));
    const query = listQuery(
        {
            search: values.search,
            status: values.status,
            source: values.source,
            payment_status: values.payment === "overdue" ? "all" : values.payment,
            overdue: values.payment === "overdue" ? "1" : "all",
            from: values.from,
            to: values.to,
            kind: values.kind,
        },
        { sort: values.sort, page },
    );
    const { data, isLoading } = useQuery({
        queryKey: [...ORDERS_KEY, "list", query],
        queryFn: () => api<Paginated<Order>>(`/orders?${query}`),
        placeholderData: keepPreviousData,
    });
    const columns = 7;
    // Only the list's own filters: the view and the board's day are not filters.
    const filtered = (Object.keys(LIST_DEFAULTS) as (keyof typeof LIST_DEFAULTS)[]).some((key) => values[key] !== LIST_DEFAULTS[key]);
    const reset = () => set({ ...LIST_DEFAULTS });

    return (
        <div className="flex flex-col gap-3">
            <ListToolbar search={search} onSearch={setSearch} placeholder={t("searchPlaceholder")} count={data && t("count", { count: data.meta.total })}>
                <FilterSelect
                    label={t("status")}
                    value={values.status}
                    onChange={(status) => set({ status })}
                    options={[
                        { value: "all", label: t("anyStatus") },
                        ...ORDER_STATUSES.map((s) => ({
                            value: s,
                            label: t(`statuses.${s}`),
                        })),
                    ]}
                />
                <FilterSelect
                    label={t("source")}
                    value={values.source}
                    onChange={(source) => set({ source })}
                    options={[
                        { value: "all", label: t("anySource") },
                        ...ORDER_SOURCES.map((s) => ({
                            value: s,
                            label: t(`sources.${s}`),
                        })),
                    ]}
                />
                <FilterSelect
                    label={t("paymentFilter")}
                    value={values.payment}
                    onChange={(payment) => set({ payment })}
                    options={[
                        { value: "all", label: t("anyPayment") },
                        ...(["pending", "paid"] as const).map((s) => ({
                            value: s,
                            label: t(`payment.${s}`),
                        })),
                        { value: "overdue", label: t("overdue") },
                    ]}
                />
                <DateRangeFilter from={values.from} to={values.to} onChange={(range) => set(range)} />
                {filtered && (
                    <Button variant="ghost" onClick={reset}>
                        {tc("resetFilters")}
                    </Button>
                )}
            </ListToolbar>

            <ListFrame>
                <ListTable>
                    <TableHeader>
                        <tr>
                            <SortableHead field="number" sort={values.sort} onSort={(sort) => set({ sort })} className="w-20">
                                №
                            </SortableHead>
                            <SortableHead field="slot" sort={values.sort} onSort={(sort) => set({ sort })} className="w-40">
                                {t("when")}
                            </SortableHead>
                            <TableHead>{t("to")}</TableHead>
                            <TableHead>{t("what")}</TableHead>
                            <SortableHead field="total" sort={values.sort} onSort={(sort) => set({ sort })} className="w-28 text-right">
                                {t("total")}
                            </SortableHead>
                            <TableHead className="w-32">{t("paymentFilter")}</TableHead>
                            <TableHead className="w-32">{t("status")}</TableHead>
                        </tr>
                    </TableHeader>
                    <TableBody>
                        {isLoading && <SkeletonRows columns={columns} />}
                        {data?.data.map((order) => {
                            const to = recipientOf(order);
                            return (
                                <ClickableRow key={order.id} onOpen={() => router.push(`/orders/${order.id}`)}>
                                    <TableCell className="font-semibold tabular-nums">#{order.number}</TableCell>
                                    <TableCell>
                                        <span className="flex flex-col">
                                            <span className="tabular-nums">{date(order.delivery_date)}</span>
                                            <SlotLabel order={order} className="type-meta" />
                                        </span>
                                    </TableCell>
                                    <TableCell className="whitespace-normal">
                                        <span className="flex flex-col">
                                            <span className="flex items-center gap-1.5 font-medium">
                                                {order.partner && <WholesaleMark />}
                                                {order.partner && !order.recipient.name ? order.partner.name : to.name}
                                            </span>
                                            <span className="type-meta truncate">{order.fulfilment === "pickup" ? t("pickup") : order.address || "—"}</span>
                                        </span>
                                    </TableCell>
                                    <TableCell className="max-w-72 whitespace-normal text-sm">
                                        <span className="line-clamp-2">{order.items.map((line) => lineText(line, locale)).join(", ")}</span>
                                    </TableCell>
                                    <TableCell className="text-right font-medium tabular-nums">{formatMoney(order.total)}</TableCell>
                                    <TableCell>
                                        <span className="flex flex-col items-start gap-1">
                                            <PaymentBadge status={order.payment_status} />
                                            {order.overdue && <span className="text-xs font-medium text-destructive">{t("overdue")}</span>}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <StatusBadge status={order.status} />
                                    </TableCell>
                                </ClickableRow>
                            );
                        })}
                        {data && data.data.length === 0 && (
                            <EmptyRow
                                columns={columns}
                                icon={filtered ? SearchXIcon : ClipboardListIcon}
                                title={filtered ? tc("noMatch") : t("empty")}
                                description={filtered ? tc("noMatchText") : t("emptyText")}
                            />
                        )}
                    </TableBody>
                </ListTable>
                {data && <ListPagination meta={data.meta} onPage={setPage} noun={t("noun")} />}
            </ListFrame>
        </div>
    );
}
