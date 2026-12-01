"use client";

import { HistoryIcon, SettingsIcon, ShieldCheckIcon, UsersIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PageHeader } from "@/components/page-header";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCan } from "@/hooks/use-can";
import { useCurrentUser } from "@/hooks/use-current-user";
import { longDay } from "@/lib/format";
import type { Permission } from "@/lib/api/types";
import { AheadCard, PeopleCard, PriceCheckBanner, SalesCard, StockCard, TopCard, useDashboard } from "./dashboard-blocks";
import { OrdersToday } from "./orders-today";

const SHORTCUTS: { href: string; key: "users" | "roles" | "activity" | "settings"; icon: LucideIcon; permission: Permission }[] = [
    { href: "/users", key: "users", icon: UsersIcon, permission: "users.view" },
    { href: "/roles", key: "roles", icon: ShieldCheckIcon, permission: "roles.view" },
    { href: "/activity", key: "activity", icon: HistoryIcon, permission: "activity.view" },
    { href: "/settings", key: "settings", icon: SettingsIcon, permission: "settings.manage" },
];

/**
 * The first page after sign-in: the daily price check, today's orders, the last two weeks' sales and the days ahead,
 * what sells, low stock, partners' money; each block only for those whose role opens its section; then shortcuts.
 */
export function HomeScreen() {
    const t = useTranslations("home");
    const tn = useTranslations("nav.items");
    const { data: me } = useCurrentUser();
    const can = useCan();
    // The shortcuts stand in for an empty page: a role that sees figures finds the sections in the menu.
    const shortcuts = SHORTCUTS.filter((item) => can(item.permission));
    const { data: board } = useDashboard();
    const lower = board ? [board.top && <TopCard key="top" top={board.top} />, board.stock && <StockCard key="stock" stock={board.stock} />, (board.partners || board.customers) && <PeopleCard key="people" partners={board.partners} customers={board.customers} />].filter(Boolean) : [];

    return (
        <div className="flex flex-col gap-6">
            <PageHeader title={me ? t("greeting", { name: me.name.split(" ")[0] }) : " "} description={t("today", { date: longDay() })} />
            {board?.prices && <PriceCheckBanner prices={board.prices} />}
            {can("orders.view") && <OrdersToday />}
            {(board?.sales || board?.ahead) && (
                <div className="grid gap-4 lg:grid-cols-5">
                    {board.sales && (
                        <div className="lg:col-span-3">
                            <SalesCard days={board.sales.days} />
                        </div>
                    )}
                    {board.ahead && (
                        <div className="lg:col-span-2">
                            <AheadCard days={board.ahead} />
                        </div>
                    )}
                </div>
            )}
            {lower.length > 0 && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{lower}</div>}
            {can("orders.view") || (board && Object.keys(board).length > 1) ? null : shortcuts.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {shortcuts.map(({ href, key, icon: Icon }) => (
                        <Link key={href} href={href} className="group rounded-xl focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                            <Card className="h-full transition-colors group-hover:border-primary/40">
                                <CardHeader className="flex flex-row items-start gap-3">
                                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                        <Icon className="size-4" />
                                    </span>
                                    <div className="flex flex-col gap-1">
                                        <CardTitle className="type-section-title">{tn(key)}</CardTitle>
                                        <CardDescription>{t(`shortcuts.${key}`)}</CardDescription>
                                    </div>
                                </CardHeader>
                            </Card>
                        </Link>
                    ))}
                </div>
            ) : (
                me && <p className="text-sm text-muted-foreground">{t("nothingYet")}</p>
            )}
        </div>
    );
}
