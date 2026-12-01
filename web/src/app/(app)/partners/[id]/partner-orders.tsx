"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarClockIcon, ClipboardListIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { ClickableRow, EmptyRow, ListFrame, ListPagination, ListTable, SkeletonRows } from "@/components/data-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api, type Paginated } from "@/lib/api/client";
import type { Order, Partner } from "@/lib/api/types";
import { date } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { type ContentLocale } from "@/lib/translations";
import { InvoiceButton, PaymentBadge, SlotLabel, StatusBadge, lineText } from "../../orders/order-bits";
import { ORDERS_KEY } from "../../orders/use-orders";

const OPEN = "new,confirmed,ready";
const FILTERS = { all: "", open: OPEN, delivered: "delivered", cancelled: "cancelled" } as const;
type Filter = keyof typeof FILTERS;

/**
 * The partner's orders. `upcoming`: a short card of those still in work, nearest first, for the overview;
 * otherwise the whole list, newest first, page by page, with a delivery note on every row.
 */
export function PartnerOrders({ partner, upcoming, onAll }: { partner: Partner; upcoming?: boolean; onAll?: () => void }) {
    return upcoming ? <Upcoming partner={partner} onAll={onAll} /> : <AllOrders partner={partner} />;
}

function Upcoming({ partner, onAll }: { partner: Partner; onAll?: () => void }) {
    const t = useTranslations("partners");
    const locale = useLocale() as ContentLocale;
    const { data } = useQuery({
        queryKey: [...ORDERS_KEY, "partner", partner.id, "upcoming"],
        queryFn: () => api<Paginated<Order>>(`/orders?filter[partner_id]=${partner.id}&filter[status]=${OPEN}&sort=slot&per_page=5`),
    });

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
                <CardTitle className="type-section-title flex items-center gap-2">
                    <CalendarClockIcon className="size-4" /> {t("inWork")}
                    {!!data?.meta.total && <span className="type-meta tabular-nums">{data.meta.total}</span>}
                </CardTitle>
                {onAll && (
                    <Button type="button" variant="link" className="h-auto p-0" onClick={onAll}>
                        {t("allOrders")}
                    </Button>
                )}
            </CardHeader>
            <CardContent>
                {data?.data.length === 0 && <p className="type-meta">{t("noneInWork")}</p>}
                <ul className="flex flex-col divide-y">
                    {data?.data.map((order) => (
                        <li key={order.id} className="flex items-center gap-3 py-2">
                            <Link href={`/orders/${order.id}`} className="flex min-w-0 flex-1 flex-col hover:underline-offset-2">
                                <span className="flex items-center gap-2 text-sm">
                                    <span className="font-semibold tabular-nums">#{order.number}</span>
                                    <span className="tabular-nums">{date(order.delivery_date)}</span>
                                    <SlotLabel order={order} className="type-meta" />
                                </span>
                                <span className="type-meta truncate">{order.items.map((line) => lineText(line, locale)).join(", ")}</span>
                            </Link>
                            <span className="text-sm font-medium tabular-nums">{formatMoney(order.total)}</span>
                            <StatusBadge status={order.status} />
                        </li>
                    ))}
                </ul>
            </CardContent>
        </Card>
    );
}

function AllOrders({ partner }: { partner: Partner }) {
    const t = useTranslations("partners");
    const to = useTranslations("orders");
    const locale = useLocale() as ContentLocale;
    const router = useRouter();
    const [filter, setFilter] = useState<Filter>("all");
    const [page, setPage] = useState(1);
    const status = FILTERS[filter];
    const { data, isLoading } = useQuery({
        queryKey: [...ORDERS_KEY, "partner", partner.id, filter, page],
        queryFn: () => api<Paginated<Order>>(`/orders?filter[partner_id]=${partner.id}${status ? `&filter[status]=${status}` : ""}&sort=-delivery_date&page=${page}&per_page=20`),
        placeholderData: keepPreviousData,
    });
    const columns = 7;

    return (
        <div className="flex flex-col gap-3">
            <ToggleGroup
                value={[filter]}
                onValueChange={(next) => {
                    if (!next[0]) return;
                    setFilter(next[0] as Filter);
                    setPage(1);
                }}
                variant="outline"
                className="w-fit"
            >
                {(Object.keys(FILTERS) as Filter[]).map((key) => (
                    <ToggleGroupItem key={key} value={key}>
                        {t(`orderFilters.${key}`)}
                    </ToggleGroupItem>
                ))}
            </ToggleGroup>
            <ListFrame>
                <ListTable>
                    <TableHeader>
                        <tr>
                            <TableHead className="w-20">№</TableHead>
                            <TableHead className="w-36">{to("when")}</TableHead>
                            <TableHead>{to("what")}</TableHead>
                            <TableHead className="w-28 text-right">{to("total")}</TableHead>
                            <TableHead className="w-32">{to("paymentFilter")}</TableHead>
                            <TableHead className="w-32">{to("status")}</TableHead>
                            <TableHead className="w-12" />
                        </tr>
                    </TableHeader>
                    <TableBody>
                        {isLoading && <SkeletonRows columns={columns} />}
                        {data?.data.map((order) => (
                            <ClickableRow key={order.id} onOpen={() => router.push(`/orders/${order.id}`)} href={`/orders/${order.id}`}>
                                <TableCell className="font-semibold tabular-nums">#{order.number}</TableCell>
                                <TableCell>
                                    <span className="flex flex-col">
                                        <span className="tabular-nums">{date(order.delivery_date)}</span>
                                        <SlotLabel order={order} className="type-meta" />
                                    </span>
                                </TableCell>
                                <TableCell className="max-w-80 text-sm whitespace-normal">
                                    <span className="line-clamp-2">{order.items.map((line) => lineText(line, locale)).join(", ")}</span>
                                </TableCell>
                                <TableCell className="text-right font-medium tabular-nums">{formatMoney(order.total)}</TableCell>
                                <TableCell>
                                    <span className="flex flex-col items-start gap-1">
                                        <PaymentBadge status={order.payment_status} />
                                        {order.overdue && <span className="text-xs font-medium text-destructive">{to("overdue")}</span>}
                                    </span>
                                </TableCell>
                                <TableCell>
                                    <StatusBadge status={order.status} />
                                </TableCell>
                                <TableCell className="text-right">{order.status !== "cancelled" && <InvoiceButton orderId={order.id} iconOnly />}</TableCell>
                            </ClickableRow>
                        ))}
                        {data && data.data.length === 0 && <EmptyRow columns={columns} icon={ClipboardListIcon} title={t("noOrders")} description={t("noOrdersText")} />}
                    </TableBody>
                </ListTable>
                {data && <ListPagination meta={data.meta} onPage={setPage} noun={to("noun")} />}
            </ListFrame>
        </div>
    );
}
