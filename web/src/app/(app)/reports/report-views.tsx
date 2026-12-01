"use client";

import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { ListFrame, ListTable } from "@/components/data-list";
import { Input } from "@/components/ui/input";
import { TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { MoneyReport, ProductType, ProductsReport, SalesReport, StockKind, StockReport } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { DayBars, ShareList, StatGrid, StatTile } from "./report-bits";

const num = (value: number) => value.toLocaleString("ru-RU").replace(/ /g, " ");

/** Sales by delivery day: the totals, money per day, and where it came from. */
export function SalesView({ data }: { data: SalesReport }) {
    const t = useTranslations("reports.sales");
    const tr = useTranslations("reports");
    const to = useTranslations("orders");
    const locale = useLocale() as ContentLocale;
    const s = data.summary;
    const orders = (count: number) => tr("ordersCount", { count });
    const groups = (list: SalesReport["kinds"], label: (row: SalesReport["kinds"][number]) => React.ReactNode) =>
        list.map((row) => ({ key: String(row.key), label: label(row), value: row.revenue, text: formatMoney(row.revenue), sub: orders(row.orders) }));

    return (
        <div className="flex flex-col gap-6">
            <StatGrid>
                <StatTile label={t("revenue")} value={formatMoney(s.revenue)} hint={orders(s.orders)} />
                <StatTile label={t("average")} value={formatMoney(s.average)} />
                <StatTile label={t("delivered")} value={formatMoney(s.delivered.revenue)} hint={orders(s.delivered.orders)} />
                <StatTile label={t("delivery")} value={formatMoney(s.delivery)} hint={s.discount > 0 ? t("discount", { sum: formatMoney(s.discount) }) : undefined} />
                <StatTile label={t("cancelled")} value={formatMoney(s.cancelled.revenue)} hint={orders(s.cancelled.orders)} tone="muted" />
            </StatGrid>
            <DayBars
                title={t("byDay")}
                days={data.days}
                value={(d) => d.revenue}
                describe={(d) => (
                    <>
                        {formatMoney(d.revenue)} · {orders(d.orders)}
                        {d.cancelled > 0 && <span className="text-muted-foreground"> · {t("cancelledCount", { count: d.cancelled })}</span>}
                    </>
                )}
            />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <ShareList title={t("byKind")} empty={tr("empty")} rows={groups(data.kinds, (r) => to(`kinds.${r.key as "retail" | "wholesale"}`))} />
                <ShareList title={t("bySource")} empty={tr("empty")} rows={groups(data.sources, (r) => to(`sources.${r.key as "site"}`))} />
                <ShareList title={t("byPayment")} empty={tr("empty")} rows={groups(data.payment_methods, (r) => pick(r.name, locale) || "—")} />
                <ShareList
                    title={t("byZone")}
                    empty={tr("empty")}
                    rows={groups(data.zones, (r) => (r.key === "pickup" ? t("pickup") : pick(r.name, locale) || t("noZone")))}
                />
                <ShareList
                    title={t("cancelReasons")}
                    empty={t("noCancelled")}
                    rows={data.cancel_reasons.map((r) => ({ key: r.reason, label: r.reason, value: r.orders, text: orders(r.orders), sub: formatMoney(r.revenue) }))}
                />
            </div>
        </div>
    );
}

type ProductFilter = "all" | ProductType;

/** What sold: every product with quantity, orders, money and discounts; filtered by type and name on the page. */
export function ProductsView({ data }: { data: ProductsReport }) {
    const t = useTranslations("reports.products");
    const tr = useTranslations("reports");
    const tp = useTranslations("products.types");
    const locale = useLocale() as ContentLocale;
    const [filter, setFilter] = useState<ProductFilter>("all");
    const [search, setSearch] = useState("");
    const items = useMemo(() => {
        const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
        return data.items.filter((item) => {
            if (filter !== "all" && item.type !== filter) return false;
            const text = `${pick(item.name, locale)} ${item.name.az ?? ""} ${item.sku ?? ""}`.toLowerCase();
            return words.every((word) => text.includes(word));
        });
    }, [data.items, filter, search, locale]);
    const sum = (key: "quantity" | "revenue" | "discount") => items.reduce((total, item) => total + item[key], 0);
    const s = data.summary;

    return (
        <div className="flex flex-col gap-6">
            <StatGrid>
                <StatTile label={t("revenue")} value={formatMoney(s.revenue)} />
                <StatTile label={t("quantity")} value={num(s.quantity)} />
                <StatTile label={t("products")} value={num(s.products)} />
                <StatTile label={t("discount")} value={formatMoney(s.discount)} tone="muted" />
            </StatGrid>
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-full sm:w-72">
                    <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("search")} className="pl-8" />
                </div>
                <ToggleGroup value={[filter]} onValueChange={(v) => v[0] && setFilter(v[0] as ProductFilter)} variant="outline" size="sm" className="flex-wrap">
                    {(["all", "bouquet", "constructor", "mix", "addon"] as const).map((key) => (
                        <ToggleGroupItem key={key} value={key}>
                            {key === "all" ? tr("all") : tp(`${key}.plural`)}
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
            </div>
            <ListFrame>
                <ListTable>
                    <TableHeader>
                        <TableRow>
                            <TableHead>{t("name")}</TableHead>
                            <TableHead className="text-right">{t("quantity")}</TableHead>
                            <TableHead className="text-right">{t("orders")}</TableHead>
                            <TableHead className="text-right">{t("revenue")}</TableHead>
                            <TableHead className="text-right">{t("discount")}</TableHead>
                            <TableHead className="text-right">{t("onSale")}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {items.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={6} className="type-meta py-8 text-center">
                                    {tr("empty")}
                                </TableCell>
                            </TableRow>
                        )}
                        {items.map((item) => (
                            <TableRow key={`${item.product_id ?? pick(item.name, "az")}`}>
                                <TableCell>
                                    <div className="flex flex-col">
                                        {item.product_id ? (
                                            <Link href={`/products/${item.product_id}`} className="font-medium hover:underline">
                                                {pick(item.name, locale)}
                                            </Link>
                                        ) : (
                                            <span className="font-medium">{pick(item.name, locale)}</span>
                                        )}
                                        <span className="type-meta">
                                            {[item.sku, tp(`${item.type}.label`)].filter(Boolean).join(" · ")}
                                        </span>
                                    </div>
                                </TableCell>
                                <TableCell className="text-right tabular-nums">{num(item.quantity)}</TableCell>
                                <TableCell className="text-right tabular-nums">{num(item.orders)}</TableCell>
                                <TableCell className="text-right font-medium tabular-nums">{formatMoney(item.revenue)}</TableCell>
                                <TableCell className="text-right tabular-nums text-muted-foreground">{item.discount > 0 ? formatMoney(item.discount) : "—"}</TableCell>
                                <TableCell className="text-right tabular-nums text-muted-foreground">{item.on_sale > 0 ? num(item.on_sale) : "—"}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                    {items.length > 0 && (
                        <TableFooter>
                            <TableRow>
                                <TableCell className="font-medium">{tr("total")}</TableCell>
                                <TableCell className="text-right tabular-nums">{num(sum("quantity"))}</TableCell>
                                <TableCell />
                                <TableCell className="text-right font-medium tabular-nums">{formatMoney(sum("revenue"))}</TableCell>
                                <TableCell className="text-right tabular-nums">{formatMoney(sum("discount"))}</TableCell>
                                <TableCell />
                            </TableRow>
                        </TableFooter>
                    )}
                </ListTable>
            </ListFrame>
        </div>
    );
}

type StockFilter = "all" | StockKind;

/** Where the stock went: per item from the start of the period to its end. */
export function StockView({ data }: { data: StockReport }) {
    const t = useTranslations("reports.stock");
    const tr = useTranslations("reports");
    const ts = useTranslations("stock");
    const [filter, setFilter] = useState<StockFilter>("all");
    const [search, setSearch] = useState("");
    const items = useMemo(() => {
        const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
        return data.items.filter(
            (item) => (filter === "all" || item.kind === filter) && words.every((word) => `${item.name} ${item.sku ?? ""}`.toLowerCase().includes(word)),
        );
    }, [data.items, filter, search]);
    const signed = (value: number) => (value === 0 ? "—" : value > 0 ? `+${num(value)}` : `−${num(-value)}`);
    const plain = (value: number) => (value === 0 ? "—" : num(value));

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-full sm:w-72">
                    <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("search")} className="pl-8" />
                </div>
                <ToggleGroup value={[filter]} onValueChange={(v) => v[0] && setFilter(v[0] as StockFilter)} variant="outline" size="sm" className="flex-wrap">
                    {(["all", "flower", "greenery", "packaging", "goods", "supply"] as const).map((key) => (
                        <ToggleGroupItem key={key} value={key}>
                            {key === "all" ? tr("all") : ts(`kinds.${key}`)}
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
            </div>
            <ListFrame>
                <ListTable>
                    <TableHeader>
                        <TableRow>
                            <TableHead>{t("name")}</TableHead>
                            <TableHead className="text-right">{t("opening")}</TableHead>
                            <TableHead className="text-right">{t("receipt")}</TableHead>
                            <TableHead className="text-right">{t("orders")}</TableHead>
                            <TableHead className="text-right">{t("writeOff")}</TableHead>
                            <TableHead className="text-right">{t("count")}</TableHead>
                            <TableHead className="text-right">{t("closing")}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {items.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={7} className="type-meta py-8 text-center">
                                    {tr("empty")}
                                </TableCell>
                            </TableRow>
                        )}
                        {items.map((item) => (
                            <TableRow key={item.id} className={cn(!item.is_active && "text-muted-foreground")}>
                                <TableCell>
                                    <div className="flex flex-col">
                                        <Link href={`/stock/${item.id}`} className="font-medium hover:underline">
                                            {item.name}
                                        </Link>
                                        <span className="type-meta">
                                            {[item.sku, ts(`kinds.${item.kind}`), ts(`unitShort.${item.unit}`)].filter(Boolean).join(" · ")}
                                        </span>
                                    </div>
                                </TableCell>
                                <TableCell className="text-right tabular-nums">{num(item.opening)}</TableCell>
                                <TableCell className="text-right tabular-nums text-status-success-foreground">{item.receipt ? `+${num(item.receipt)}` : "—"}</TableCell>
                                <TableCell className="text-right font-medium tabular-nums">{plain(item.orders)}</TableCell>
                                <TableCell className={cn("text-right tabular-nums", item.write_off > 0 && "text-destructive")}>{plain(item.write_off)}</TableCell>
                                <TableCell className="text-right tabular-nums text-muted-foreground">{signed(item.count)}</TableCell>
                                <TableCell className={cn("text-right font-medium tabular-nums", item.closing < 0 && "text-destructive")}>{num(item.closing)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </ListTable>
            </ListFrame>
        </div>
    );
}

/** The money taken: by day (orders and partners), by payment method and by who took it — to check the till. */
export function MoneyView({ data }: { data: MoneyReport }) {
    const t = useTranslations("reports.money");
    const tr = useTranslations("reports");
    const locale = useLocale() as ContentLocale;
    const s = data.summary;
    const payments = (count: number) => t("paymentsCount", { count });

    return (
        <div className="flex flex-col gap-6">
            <StatGrid>
                <StatTile label={t("total")} value={formatMoney(s.total)} hint={payments(s.count)} />
                <StatTile label={t("orders")} value={formatMoney(s.orders)} />
                <StatTile label={t("partners")} value={formatMoney(s.partners)} />
            </StatGrid>
            <DayBars
                title={t("byDay")}
                days={data.days}
                value={(d) => d.total}
                describe={(d) => (
                    <>
                        {formatMoney(d.total)}
                        {d.partners > 0 && (
                            <span className="text-muted-foreground">
                                {" "}
                                · {t("ordersShort", { sum: formatMoney(d.orders) })} · {t("partnersShort", { sum: formatMoney(d.partners) })}
                            </span>
                        )}
                    </>
                )}
            />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <ShareList
                    title={t("byMethod")}
                    empty={tr("empty")}
                    rows={data.methods.map((r) => ({ key: String(r.id), label: pick(r.name, locale) || "—", value: r.amount, text: formatMoney(r.amount), sub: payments(r.count) }))}
                />
                <ShareList
                    title={t("byPerson")}
                    empty={tr("empty")}
                    rows={data.people.map((r) => ({ key: String(r.id), label: r.name ?? t("nobody"), value: r.amount, text: formatMoney(r.amount), sub: payments(r.count) }))}
                />
            </div>
        </div>
    );
}
