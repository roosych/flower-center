"use client";

import { useQuery } from "@tanstack/react-query";
import {
    AlertTriangleIcon,
    ArrowDownRightIcon,
    ArrowRightIcon,
    ArrowUpRightIcon,
    CalendarDaysIcon,
    CheckCheckIcon,
    ContactRoundIcon,
    FlowerIcon,
    HandshakeIcon,
    ImageIcon,
    TagIcon,
    TrendingUpIcon,
    WarehouseIcon,
} from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api/client";
import type { Dashboard, DayFigures } from "@/lib/api/types";
import { date, weekday } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";

export function useDashboard() {
    return useQuery({
        queryKey: ["dashboard"],
        queryFn: async () => (await api<{ data: Dashboard }>("/dashboard")).data,
        refetchInterval: 120_000,
    });
}

/**
 * The daily price check on top of the home page: loud until someone checks the prices today, then a quiet line saying
 * who did and how many they changed.
 */
export function PriceCheckBanner({ prices }: { prices: NonNullable<Dashboard["prices"]> }) {
    const t = useTranslations("dashboard.prices");
    const { last } = prices;

    if (prices.checked_today && last) {
        return (
            <Link
                href="/prices"
                className="flex items-center gap-3 rounded-xl border border-status-success/30 bg-status-success-muted px-4 py-2.5 text-sm text-status-success-foreground hover:border-status-success/60"
            >
                <CheckCheckIcon className="size-4 shrink-0" />
                <span className="flex-1">{t("done", { time: last.at ? new Date(last.at).toTimeString().slice(0, 5) : "", name: last.user?.name ?? "—", count: last.changed })}</span>
                <ArrowRightIcon className="size-4" />
            </Link>
        );
    }

    return (
        <div className="flex flex-col gap-3 rounded-xl border border-status-warning/50 bg-status-warning-muted p-4 sm:flex-row sm:items-center">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-status-warning/15 text-status-warning-foreground">
                <TagIcon className="size-5" />
            </span>
            <div className="flex flex-1 flex-col gap-0.5">
                <span className="font-semibold text-status-warning-foreground">{t("title")}</span>
                <span className="text-sm text-status-warning-foreground/80">
                    {last ? t("last", { date: date(last.checked_on), name: last.user?.name ?? "—" }) : t("never")}
                </span>
            </div>
            <Button nativeButton={false} render={<Link href="/prices" />}>
                {t("action")} <ArrowRightIcon />
            </Button>
        </div>
    );
}

/** This week's money against the week before, with the 14 days as bars (hover for the day). */
export function SalesCard({ days }: { days: DayFigures[] }) {
    const t = useTranslations("dashboard.sales");
    const [hover, setHover] = useState<number | null>(null);
    const previous = days.slice(0, 7);
    const current = days.slice(7);
    const sum = (list: DayFigures[], key: "revenue" | "orders") => list.reduce((total, d) => total + d[key], 0);
    const revenue = sum(current, "revenue");
    const before = sum(previous, "revenue");
    const orders = sum(current, "orders");
    const change = before > 0 ? Math.round(((revenue - before) / before) * 100) : null;
    const max = Math.max(...days.map((d) => d.revenue), 1);
    const shown = hover !== null ? days[hover] : null;

    return (
        <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                    <CardTitle className="type-section-title flex items-center gap-2">
                        <TrendingUpIcon className="size-4" /> {t("title")}
                    </CardTitle>
                    <span className="text-2xl font-semibold tabular-nums">{formatMoney(revenue)}</span>
                    <span className="type-meta flex flex-wrap items-center gap-x-2">
                        {change !== null && (
                            <span className={cn("inline-flex items-center font-medium", change >= 0 ? "text-status-success-foreground" : "text-destructive")}>
                                {change >= 0 ? <ArrowUpRightIcon className="size-3.5" /> : <ArrowDownRightIcon className="size-3.5" />}
                                {change > 0 ? "+" : ""}
                                {change}%
                            </span>
                        )}
                        {t("vsBefore", { sum: formatMoney(before) })}
                    </span>
                </div>
                <div className="flex flex-col items-end gap-1 text-right">
                    <span className="type-meta">{t("orders")}</span>
                    <span className="text-lg font-semibold tabular-nums">{orders}</span>
                    <span className="type-meta">{t("average", { sum: formatMoney(orders ? Math.round(revenue / orders) : 0) })}</span>
                </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
                <div className="h-5 text-sm" aria-live="polite">
                    {shown && (
                        <span>
                            <span className="font-medium">{weekday(shown.date)}</span> · {formatMoney(shown.revenue)} · {t("ordersCount", { count: shown.orders })}
                        </span>
                    )}
                </div>
                <div className="flex h-32 items-end gap-1 border-b" onMouseLeave={() => setHover(null)}>
                    {days.map((d, i) => (
                        <button
                            key={d.date}
                            type="button"
                            aria-label={`${weekday(d.date)}: ${formatMoney(d.revenue)}`}
                            onMouseEnter={() => setHover(i)}
                            onFocus={() => setHover(i)}
                            onBlur={() => setHover(null)}
                            className="group flex h-full flex-1 items-end focus-visible:outline-none"
                        >
                            <span
                                className={cn(
                                    "w-full rounded-t-[4px] transition-opacity",
                                    i >= 7 ? "bg-primary" : "bg-primary/30",
                                    hover !== null && hover !== i && "opacity-50",
                                    "group-focus-visible:ring-2 group-focus-visible:ring-ring",
                                )}
                                style={{ height: `${Math.max((d.revenue / max) * 100, d.revenue ? 3 : 1)}%` }}
                            />
                        </button>
                    ))}
                </div>
                <div className="flex items-center justify-between gap-3">
                    <span className="type-meta">{weekday(days[0].date)}</span>
                    <span className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                            <span className="size-2.5 rounded-sm bg-primary/30" /> {t("weekBefore")}
                        </span>
                        <span className="flex items-center gap-1.5">
                            <span className="size-2.5 rounded-sm bg-primary" /> {t("thisWeek")}
                        </span>
                    </span>
                    <span className="type-meta">{t("today")}</span>
                </div>
            </CardContent>
        </Card>
    );
}

/** The next seven days: orders already booked, to plan flowers and couriers. */
export function AheadCard({ days }: { days: DayFigures[] }) {
    const t = useTranslations("dashboard.ahead");
    const max = Math.max(...days.map((d) => d.orders), 1);

    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    <CalendarDaysIcon className="size-4" /> {t("title")}
                </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-0.5">
                {days.map((d) => (
                    <Link key={d.date} href={`/orders?date=${d.date}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                        <span className="w-20 shrink-0 font-medium capitalize">{weekday(d.date)}</span>
                        <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-muted">
                            <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${(d.orders / max) * 100}%` }} />
                        </span>
                        <span className="w-24 shrink-0 text-right tabular-nums">{d.orders ? t("orders", { count: d.orders }) : <span className="text-muted-foreground">—</span>}</span>
                        <span className="hidden w-20 shrink-0 text-right text-muted-foreground tabular-nums sm:block">{d.revenue ? formatMoney(d.revenue) : ""}</span>
                    </Link>
                ))}
            </CardContent>
        </Card>
    );
}

/** What sold most in 30 days, by money. */
export function TopCard({ top }: { top: NonNullable<Dashboard["top"]> }) {
    const t = useTranslations("dashboard.top");
    const locale = useLocale() as ContentLocale;

    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    <FlowerIcon className="size-4" /> {t("title")}
                </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1">
                {top.length === 0 && <p className="type-meta">{t("empty")}</p>}
                {top.map((p, i) => (
                    <Link key={p.product_id} href={`/products/${p.product_id}`} className="flex items-center gap-3 rounded-lg p-1.5 text-sm hover:bg-muted">
                        <span className="w-4 text-center text-muted-foreground tabular-nums">{i + 1}</span>
                        {p.photo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.photo} alt="" className="size-9 shrink-0 rounded-md object-cover" />
                        ) : (
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                <ImageIcon className="size-4" />
                            </span>
                        )}
                        <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-medium">{pick(p.name, locale)}</span>
                            <span className="type-meta">{t("sold", { count: p.quantity })}</span>
                        </span>
                        <span className="font-medium tabular-nums">{formatMoney(p.revenue)}</span>
                    </Link>
                ))}
            </CardContent>
        </Card>
    );
}

/** Stock running low: what to buy or grow. */
export function StockCard({ stock }: { stock: NonNullable<Dashboard["stock"]> }) {
    const t = useTranslations("dashboard.stock");
    const tu = useTranslations("stock.unitShort");

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
                <CardTitle className="type-section-title flex items-center gap-2">
                    <WarehouseIcon className={cn("size-4", stock.low_count > 0 && "text-status-warning-foreground")} /> {t("title")}
                </CardTitle>
                <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/stock?low=1" />}>
                    {t("all", { count: stock.low_count })}
                </Button>
            </CardHeader>
            <CardContent className="flex flex-col gap-1">
                {stock.low.length === 0 && <p className="type-meta">{t("empty")}</p>}
                {stock.low.map((item) => (
                    <Link key={item.id} href={`/stock/${item.id}`} className="flex items-center gap-3 rounded-lg p-1.5 text-sm hover:bg-muted">
                        <span className="min-w-0 flex-1 truncate">{item.name}</span>
                        <span className={cn("font-medium tabular-nums", item.available <= 0 ? "text-destructive" : "text-status-warning-foreground")}>
                            {item.available} {tu(item.unit)}
                        </span>
                        <span className="type-meta w-16 text-right tabular-nums">{t("min", { count: item.min_quantity })}</span>
                    </Link>
                ))}
            </CardContent>
        </Card>
    );
}

/** Partners' money and requests, and new customers. */
export function PeopleCard({ partners, customers }: Pick<Dashboard, "partners" | "customers">) {
    const t = useTranslations("dashboard.people");

    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    <HandshakeIcon className="size-4" /> {t("title")}
                </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1 text-sm">
                {partners && (
                    <>
                        <Row href="/partners?status=pending" label={t("pending")} value={partners.pending} tone={partners.pending ? "warning" : undefined} />
                        <Row href="/partners?debt=owed" label={t("owed")} value={formatMoney(partners.owed)} />
                        <Row
                            href="/partners?debt=overdue"
                            label={t("overdue", { count: partners.overdue_count })}
                            value={formatMoney(partners.overdue)}
                            tone={partners.overdue ? "danger" : undefined}
                            icon={partners.overdue ? AlertTriangleIcon : undefined}
                        />
                    </>
                )}
                {customers && (
                    <Row href="/customers" label={t("newCustomers")} value={`+${customers.new_week}`} hint={t("customersTotal", { count: customers.total })} icon={ContactRoundIcon} />
                )}
            </CardContent>
        </Card>
    );
}

function Row({
    href,
    label,
    value,
    hint,
    tone,
    icon: Icon,
}: {
    href: string;
    label: string;
    value: React.ReactNode;
    hint?: string;
    tone?: "warning" | "danger";
    icon?: typeof AlertTriangleIcon;
}) {
    return (
        <Link href={href} className="flex items-center gap-3 rounded-lg p-1.5 hover:bg-muted">
            <span className="flex min-w-0 flex-1 items-center gap-2">
                {Icon && <Icon className={cn("size-4 shrink-0", tone === "danger" ? "text-destructive" : "text-muted-foreground")} />}
                <span className="truncate">{label}</span>
                {hint && <span className="type-meta truncate">{hint}</span>}
            </span>
            <span className={cn("font-semibold tabular-nums", tone === "warning" && "text-status-warning-foreground", tone === "danger" && "text-destructive")}>{value}</span>
        </Link>
    );
}
