"use client";

import { addDays, format, parse } from "date-fns";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, KanbanSquareIcon, ListIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { RequirePermission } from "@/components/require-permission";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/hooks/use-can";
import { useListParams } from "@/hooks/use-list-params";
import { DATE_FORMAT } from "@/lib/format";
import { cn } from "@/lib/utils";
import { OrderBoard } from "./order-board";
import { LIST_DEFAULTS, OrderList } from "./order-list";

const ISO = "yyyy-MM-dd";
const today = () => format(new Date(), ISO);

export function OrdersScreen() {
    return (
        <RequirePermission permission="orders.view">
            <Orders />
        </RequirePermission>
    );
}

/** Orders on a board for a day (the work) or in a list (to find one). The view and the day live in the address. */
function Orders() {
    const t = useTranslations("orders");
    const can = useCan();
    const params = useListParams({
        view: "board",
        date: "",
        ...LIST_DEFAULTS,
        sort: "-number",
    });
    const { values, set } = params;
    const view = values.view === "list" ? "list" : "board";
    const day = values.date || today();

    return (
        <div className="flex flex-col gap-6">
            <PageHeader
                title={t("title")}
                description={t("description")}
                actions={
                    can("orders.create") && (
                        <Button
                            nativeButton={false}
                            render={
                                <Link
                                    href={`/orders/new?${new URLSearchParams({ ...(view === "board" && values.date ? { date: day } : {}), ...(values.kind === "wholesale" ? { kind: "wholesale" } : {}) })}`}
                                />
                            }
                        >
                            <PlusIcon /> {t("add")}
                        </Button>
                    )
                }
            >
                <div className="flex flex-wrap items-center gap-3">
                    <Tabs value={view} onValueChange={(next) => set({ view: String(next) })}>
                        <TabsList>
                            <TabsTrigger value="board">
                                <KanbanSquareIcon /> {t("board")}
                            </TabsTrigger>
                            <TabsTrigger value="list">
                                <ListIcon /> {t("list")}
                            </TabsTrigger>
                        </TabsList>
                    </Tabs>
                    {view === "board" && <DayPicker value={day} onChange={(date) => set({ date: date === today() ? "" : date })} />}
                    <Tabs value={values.kind} onValueChange={(next) => set({ kind: String(next) })}>
                        <TabsList>
                            {(["all", "retail", "wholesale"] as const).map((kind) => (
                                <TabsTrigger key={kind} value={kind}>
                                    {t(`kinds.${kind}`)}
                                </TabsTrigger>
                            ))}
                        </TabsList>
                    </Tabs>
                </div>
            </PageHeader>

            {view === "board" ? <OrderBoard date={day} kind={values.kind} /> : <OrderList values={values} page={params.page} set={set} setPage={params.setPage} />}
        </div>
    );
}

/** ‹ Today › with a calendar: the board's day. */
function DayPicker({ value, onChange }: { value: string; onChange: (date: string) => void }) {
    const t = useTranslations("orders");
    const [open, setOpen] = useState(false);
    const current = parse(value, ISO, new Date());
    const shift = (days: number) => onChange(format(addDays(current, days), ISO));
    const label = value === today() ? t("today") : value === format(addDays(new Date(), 1), ISO) ? t("tomorrow") : value === format(addDays(new Date(), -1), ISO) ? t("yesterday") : null;

    return (
        <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" onClick={() => shift(-1)} aria-label={t("prevDay")}>
                <ChevronLeftIcon />
            </Button>
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger render={<Button variant="outline" size="sm" className="min-w-44 justify-start tabular-nums" />}>
                    <CalendarIcon />
                    {format(current, DATE_FORMAT)}
                    {label && <span className="text-muted-foreground">· {label}</span>}
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                        mode="single"
                        selected={current}
                        onSelect={(date) => {
                            if (date) onChange(format(date, ISO));
                            setOpen(false);
                        }}
                    />
                </PopoverContent>
            </Popover>
            <Button variant="outline" size="icon-sm" onClick={() => shift(1)} aria-label={t("nextDay")}>
                <ChevronRightIcon />
            </Button>
            {value !== today() && (
                <Button variant="ghost" size="sm" className={cn("ml-1")} onClick={() => onChange(today())}>
                    {t("today")}
                </Button>
            )}
        </div>
    );
}
