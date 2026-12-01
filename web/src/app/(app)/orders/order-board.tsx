"use client";

import { DndContext, type DragEndEvent, DragOverlay, type DragStartEvent, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangleIcon, MapPinIcon, XCircleIcon } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { RowActions } from "@/components/data-list";
import { Badge } from "@/components/ui/badge";
import { useCan } from "@/hooks/use-can";
import { api, type Paginated } from "@/lib/api/client";
import type { Order, OrderStatus } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { CancelDialog, PaymentBadge, SlotLabel, StatusDot, WholesaleMark, lineText, recipientOf } from "./order-bits";
import { BOARD_STATUSES, type CancelStock, ORDERS_KEY, canMoveTo, cancelBlock, useChangeStatus } from "./use-orders";

/**
 * The day's orders in columns by status. A card is dragged to the next column (or back, for a mistake; a delivered
 * one only back to "ready", the columns it may not go to are dimmed); within a column the earliest window comes
 * first. Cancelled orders are listed under the board.
 */
export function OrderBoard({ date, kind = "all" }: { date: string; kind?: string }) {
    const t = useTranslations("orders");
    const can = useCan();
    const queryClient = useQueryClient();
    const movable = can("orders.status");
    const key = [...ORDERS_KEY, "board", date, kind];
    const { data } = useQuery({
        queryKey: key,
        queryFn: async () => (await api<Paginated<Order>>(`/orders?filter[date]=${date}${kind !== "all" ? `&filter[kind]=${kind}` : ""}&sort=slot&per_page=500`)).data,
        refetchInterval: 30_000,
    });
    const change = useChangeStatus();
    const [dragging, setDragging] = useState<Order | null>(null);
    const [cancelling, setCancelling] = useState<Order | null>(null);
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

    const move = (order: Order, status: OrderStatus, reason?: string, stock?: CancelStock) => {
        if (order.status === status) return;
        if (status !== "cancelled" && !canMoveTo(order.status, status)) {
            toast.error(
                t("cannotMove", {
                    from: t(`statuses.${order.status}`),
                    to: t(`statuses.${status}`),
                }),
            );
            return;
        }
        // Shown in the new column at once; the answer (or a refusal) settles it.
        queryClient.setQueryData<Order[]>(key, (list) => list?.map((o) => (o.id === order.id ? { ...o, status } : o)));
        change.mutate({ order, status, reason, stock });
    };

    const onDragStart = (event: DragStartEvent) => setDragging(data?.find((o) => o.id === event.active.id) ?? null);
    const onDragEnd = (event: DragEndEvent) => {
        setDragging(null);
        const order = data?.find((o) => o.id === event.active.id);
        if (order && event.over) move(order, event.over.id as OrderStatus);
    };

    if (!data) {
        return (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                {BOARD_STATUSES.map((status) => (
                    <div key={status} className="h-64 animate-pulse rounded-xl bg-muted" />
                ))}
            </div>
        );
    }
    const cancelled = data.filter((o) => o.status === "cancelled");

    return (
        <div className="flex flex-col gap-4">
            <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
                <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
                    {BOARD_STATUSES.map((status) => {
                        const orders = data.filter((o) => o.status === status);
                        return (
                            <Column
                                key={status}
                                status={status}
                                count={orders.length}
                                total={orders.reduce((sum, o) => sum + o.total, 0)}
                                blocked={!!dragging && dragging.status !== status && !canMoveTo(dragging.status, status)}
                            >
                                {orders.map((order) => (
                                    <DraggableCard key={order.id} order={order} disabled={!movable} onCancel={movable && !cancelBlock(order) ? () => setCancelling(order) : undefined} />
                                ))}
                                {orders.length === 0 && <p className="type-meta px-1 py-6 text-center">{t("emptyColumn")}</p>}
                            </Column>
                        );
                    })}
                </div>
                <DragOverlay dropAnimation={null}>{dragging && <OrderCard order={dragging} lifted />}</DragOverlay>
            </DndContext>

            {cancelled.length > 0 && (
                <div className="flex flex-col gap-2">
                    <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                        <XCircleIcon className="size-4" /> {t("cancelledThatDay", { count: cancelled.length })}
                    </span>
                    <div className="flex flex-wrap gap-2">
                        {cancelled.map((order) => (
                            <Link key={order.id} href={`/orders/${order.id}`} className="rounded-lg border bg-card px-3 py-1.5 text-sm hover:bg-muted">
                                <span className="font-medium">#{order.number}</span> <span className="text-muted-foreground">· {order.cancel_reason}</span>
                            </Link>
                        ))}
                    </div>
                </div>
            )}

            <CancelDialog
                key={cancelling?.id ?? "none"}
                order={cancelling}
                pending={change.isPending}
                onClose={() => setCancelling(null)}
                onConfirm={(reason, stock) => {
                    if (cancelling) move(cancelling, "cancelled", reason, stock);
                    setCancelling(null);
                }}
            />
        </div>
    );
}

function Column({ status, count, total, blocked, children }: { status: OrderStatus; count: number; total: number; blocked: boolean; children: React.ReactNode }) {
    const t = useTranslations("orders");
    const { setNodeRef, isOver } = useDroppable({
        id: status,
        disabled: blocked,
    });

    return (
        <section
            ref={setNodeRef}
            className={cn(
                "flex min-h-72 w-72 shrink-0 snap-start flex-col gap-2 rounded-xl border bg-muted/40 p-2 transition-colors xl:w-auto xl:flex-1",
                isOver && "border-primary bg-primary/5",
                blocked && "opacity-40",
            )}
        >
            <header className="flex items-center gap-2 px-1 pt-1">
                <StatusDot status={status} />
                <span className="text-sm font-semibold">{t(`statuses.${status}`)}</span>
                <span className="text-sm text-muted-foreground tabular-nums">{count}</span>
                {total > 0 && <span className="ml-auto text-xs text-muted-foreground tabular-nums">{formatMoney(total)}</span>}
            </header>
            {children}
        </section>
    );
}

function DraggableCard({ order, disabled, onCancel }: { order: Order; disabled: boolean; onCancel?: () => void }) {
    const { setNodeRef, listeners, attributes, isDragging } = useDraggable({
        id: order.id,
        disabled,
    });
    return (
        <div ref={setNodeRef} {...listeners} {...attributes} className={cn("touch-none", isDragging && "opacity-30")}>
            <OrderCard order={order} onCancel={onCancel} />
        </div>
    );
}

/** A card on the board: when, to whom and where, what, how much and whether it is paid. */
export function OrderCard({ order, lifted, onCancel }: { order: Order; lifted?: boolean; onCancel?: () => void }) {
    const t = useTranslations("orders");
    const locale = useLocale() as ContentLocale;
    const to = recipientOf(order);
    const [first, ...rest] = order.items;

    return (
        <article className={cn("flex flex-col gap-2 rounded-lg border bg-card p-3 text-sm shadow-xs", lifted && "rotate-2 shadow-lg", order.late && "border-status-danger/60")}>
            <div className="flex items-center gap-2">
                <Link href={`/orders/${order.id}`} className="font-semibold hover:underline" onPointerDown={(e) => e.stopPropagation()}>
                    #{order.number}
                </Link>
                <SlotLabel order={order} className="text-muted-foreground" />
                {order.late && (
                    <Badge variant="danger" className="gap-1">
                        <AlertTriangleIcon className="size-3" /> {t("late")}
                    </Badge>
                )}
                <span className="ml-auto" onPointerDown={(e) => e.stopPropagation()}>
                    {onCancel && (
                        <RowActions
                            actions={[
                                {
                                    label: t("cancelOrder"),
                                    icon: XCircleIcon,
                                    onSelect: onCancel,
                                    destructive: true,
                                },
                            ]}
                        />
                    )}
                </span>
            </div>
            <div className="flex flex-col">
                <span className="flex items-center gap-1.5 font-medium">
                    {order.partner && <WholesaleMark />}
                    <span className="truncate">{order.partner && !order.recipient.name ? order.partner.name : to.name}</span>
                </span>
                {order.fulfilment === "delivery" ? (
                    <span className="type-meta flex items-center gap-1 truncate">
                        <MapPinIcon className="size-3 shrink-0" />
                        <span className="truncate">{order.address || pick(order.zone?.name, locale) || t("noAddress")}</span>
                    </span>
                ) : (
                    <span className="type-meta">{t("pickup")}</span>
                )}
            </div>
            {first && (
                <div className="flex items-center gap-2">
                    {first.photo_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={first.photo_url} alt="" className="size-9 shrink-0 rounded-md object-cover" />
                    )}
                    <span className="line-clamp-2 text-xs">
                        {lineText(first, locale)}
                        {rest.length > 0 && <span className="text-muted-foreground"> {t("andMore", { count: rest.length })}</span>}
                    </span>
                </div>
            )}
            <div className="flex items-center gap-2">
                <span className="font-semibold tabular-nums">{formatMoney(order.total)}</span>
                <PaymentBadge status={order.payment_status} />
            </div>
            {(order.florist || order.courier) && (
                <div className="type-meta flex flex-wrap gap-x-2">
                    {order.florist && <span>✿ {order.florist.name}</span>}
                    {order.courier && <span>⇢ {order.courier.name}</span>}
                </div>
            )}
        </article>
    );
}
