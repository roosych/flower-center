"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ContactRoundIcon, PlusIcon, SearchXIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ClickableRow, EmptyRow, ListFrame, ListPagination, ListTable, ListToolbar, SkeletonRows, SortableHead } from "@/components/data-list";
import { FilterSelect } from "@/components/filter-select";
import { PageHeader } from "@/components/page-header";
import { RequirePermission } from "@/components/require-permission";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { useCan } from "@/hooks/use-can";
import { listQuery, useListParams } from "@/hooks/use-list-params";
import { useSearchBox } from "@/hooks/use-search-box";
import { api, type Paginated } from "@/lib/api/client";
import type { Customer } from "@/lib/api/types";
import { date } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { CUSTOMERS_KEY } from "./use-customers";

const DEFAULTS = { search: "", orders: "all", alert: "all" };

export function CustomersScreen() {
    return (
        <RequirePermission permission="customers.view">
            <Customers />
        </RequirePermission>
    );
}

/** Retail customers: who they are, how often and how much they buy; a click opens the card. */
function Customers() {
    const t = useTranslations("customers");
    const tc = useTranslations("common");
    const can = useCan();
    const router = useRouter();
    const { values, set, page, setPage } = useListParams({ ...DEFAULTS, sort: "" });
    const [search, setSearch] = useSearchBox(values.search, (value) => set({ search: value }));
    const query = listQuery({ search: values.search, orders: values.orders, alert: values.alert === "with" ? "1" : "all" }, { sort: values.sort, page });
    const { data, isLoading } = useQuery({
        queryKey: [...CUSTOMERS_KEY, "list", query],
        queryFn: () => api<Paginated<Customer>>(`/customers?${query}`),
        placeholderData: keepPreviousData,
    });
    const filtered = values.search !== "" || values.orders !== "all" || values.alert !== "all";
    const sort = (field: string, label: string, className: string) => (
        <SortableHead field={field} sort={values.sort} onSort={(next) => set({ sort: next })} className={className}>
            {label}
        </SortableHead>
    );
    const columns = 5;

    return (
        <div className="flex flex-col gap-6">
            <PageHeader
                title={t("title")}
                description={t("description")}
                actions={
                    can("customers.manage") && (
                        <Button nativeButton={false} render={<Link href="/customers/new" />}>
                            <PlusIcon /> {t("add")}
                        </Button>
                    )
                }
            />

            <div className="flex flex-col gap-3">
                <ListToolbar search={search} onSearch={setSearch} placeholder={t("searchPlaceholder")} count={data && t("count", { count: data.meta.total })}>
                    <FilterSelect
                        label={t("filterOrders")}
                        value={values.orders}
                        onChange={(orders) => set({ orders })}
                        options={[
                            { value: "all", label: t("anyOrders") },
                            { value: "repeat", label: t("ordersRepeat") },
                            { value: "none", label: t("ordersNone") },
                        ]}
                    />
                    <FilterSelect
                        label={t("filterAlert")}
                        value={values.alert}
                        onChange={(alert) => set({ alert })}
                        options={[
                            { value: "all", label: t("anyAlert") },
                            { value: "with", label: t("withAlert") },
                        ]}
                    />
                    {filtered && (
                        <Button variant="ghost" onClick={() => set({ search: "", orders: "all", alert: "all" })}>
                            {tc("resetFilters")}
                        </Button>
                    )}
                </ListToolbar>

                <ListFrame>
                    <ListTable>
                        <TableHeader>
                            <tr>
                                {sort("name", t("name"), "")}
                                <TableHead className="w-48">{t("phone")}</TableHead>
                                {sort("orders_count", t("orders"), "w-28 text-right")}
                                {sort("spent", t("spent"), "w-32 text-right")}
                                {sort("last_order_on", t("lastOrder"), "w-36")}
                            </tr>
                        </TableHeader>
                        <TableBody>
                            {isLoading && <SkeletonRows columns={columns} />}
                            {data?.data.map((customer) => (
                                <ClickableRow key={customer.id} onOpen={() => router.push(`/customers/${customer.id}`)} href={`/customers/${customer.id}`}>
                                    <TableCell>
                                        <span className="flex min-w-0 flex-col">
                                            <span className="flex items-center gap-2 font-medium">
                                                {customer.name}
                                                {customer.alert && (
                                                    <Badge variant="warning" title={customer.alert}>
                                                        <TriangleAlertIcon /> {t("alert")}
                                                    </Badge>
                                                )}
                                            </span>
                                            {customer.email && <span className="type-meta truncate">{customer.email}</span>}
                                        </span>
                                    </TableCell>
                                    <TableCell className="tabular-nums">{formatPhone(customer.phone)}</TableCell>
                                    <TableCell className="text-right tabular-nums">{customer.stats?.orders_count || "—"}</TableCell>
                                    <TableCell className="text-right font-medium tabular-nums">{customer.stats?.spent ? formatMoney(customer.stats.spent) : "—"}</TableCell>
                                    <TableCell className="tabular-nums">{customer.stats?.last_order_on ? date(customer.stats.last_order_on) : "—"}</TableCell>
                                </ClickableRow>
                            ))}
                            {data && data.data.length === 0 && (
                                <EmptyRow
                                    columns={columns}
                                    icon={filtered ? SearchXIcon : ContactRoundIcon}
                                    title={filtered ? tc("noMatch") : t("empty")}
                                    description={filtered ? tc("noMatchText") : t("emptyText")}
                                />
                            )}
                        </TableBody>
                    </ListTable>
                    {data && <ListPagination meta={data.meta} onPage={setPage} noun={t("noun")} />}
                </ListFrame>
            </div>
        </div>
    );
}
