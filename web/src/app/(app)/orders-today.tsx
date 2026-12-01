"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangleIcon, ArrowRightIcon, BanknoteIcon, ClipboardListIcon, InboxIcon, TruckIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { SummaryStrip } from "@/components/data-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api/client";
import type { Order, OrderSummary } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { SlotLabel, StatusBadge, recipientOf } from "./orders/order-bits";

/** Today's orders on the home page: how many where, the money, the late ones and the next to go. */
export function OrdersToday() {
    const t = useTranslations("ordersToday");
    const { data } = useQuery({
        queryKey: ["orders", "summary"],
        queryFn: async () => (await api<{ data: OrderSummary }>("/orders/summary")).data,
        refetchInterval: 60_000,
    });
    if (!data) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;
    const open = data.counts.new + data.counts.confirmed;

    return (
        <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
                <h2 className="type-section-title">{t("title")}</h2>
                <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/orders" />}>
                    {t("openBoard")} <ArrowRightIcon />
                </Button>
            </div>
            <SummaryStrip
                items={[
                    {
                        label: t("toMake"),
                        value: open,
                        icon: ClipboardListIcon,
                        tone: "info",
                        hint: t("byStatus", {
                            new: data.counts.new,
                            confirmed: data.counts.confirmed,
                        }),
                    },
                    {
                        label: t("readyToGo"),
                        value: data.counts.ready,
                        icon: TruckIcon,
                        tone: "live",
                        hint: t("delivered", { count: data.counts.delivered }),
                    },
                    {
                        label: t("revenue"),
                        value: formatMoney(data.revenue),
                        icon: BanknoteIcon,
                        tone: "success",
                        hint: t("paid", { sum: formatMoney(data.paid) }),
                    },
                    {
                        label: t("newWaiting"),
                        value: data.new_waiting,
                        icon: InboxIcon,
                        tone: data.new_waiting ? "warning" : "neutral",
                        hint: t("newWaitingHint"),
                    },
                ]}
            />
            <div className="grid gap-4 lg:grid-cols-2">
                <OrderListCard title={t("late")} icon={AlertTriangleIcon} orders={data.late} empty={t("noLate")} danger />
                <OrderListCard title={t("next")} icon={ClipboardListIcon} orders={data.next} empty={t("noNext")} />
            </div>
        </div>
    );
}

function OrderListCard({ title, icon: Icon, orders, empty, danger }: { title: string; icon: typeof ClipboardListIcon; orders: Order[]; empty: string; danger?: boolean }) {
    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    <Icon className={danger && orders.length ? "size-4 text-destructive" : "size-4"} /> {title}
                </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1">
                {orders.length === 0 && <p className="type-meta">{empty}</p>}
                {orders.map((order) => (
                    <Link key={order.id} href={`/orders/${order.id}`} className="flex items-center gap-3 rounded-lg p-2 text-sm hover:bg-muted">
                        <span className="w-14 font-semibold">#{order.number}</span>
                        <SlotLabel order={order} className="w-28 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate">{recipientOf(order).name}</span>
                        <StatusBadge status={order.status} />
                    </Link>
                ))}
            </CardContent>
        </Card>
    );
}
