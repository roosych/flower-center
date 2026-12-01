"use client";

import {
    
    ClockIcon,
    PackageOpenIcon,
    PrinterIcon,
    StoreIcon,
    Trash2Icon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormDialog } from "@/components/form-dialog";
import { TextField } from "@/components/form-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
    Order,
    OrderLine,
    OrderStatus,
    PaymentStatus,
} from "@/lib/api/types";
import { formatPhone } from "@/lib/phone";
import { toneFill } from "@/lib/tone";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { type CancelStock, PAYMENT_TONE, STATUS_TONE } from "./use-orders";

/** Opens the order's delivery note in a new tab, ready to print. */
export function InvoiceButton({
    orderId,
    iconOnly,
}: {
    orderId: number;
    iconOnly?: boolean;
}) {
    const t = useTranslations("invoice");
    const href = `/print/orders/${orderId}/invoice?print=1`;
    return iconOnly ? (
        <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("printInvoice")}
            title={t("printInvoice")}
            nativeButton={false}
            render={<a href={href} target="_blank" rel="noopener" />}
        >
            <PrinterIcon />
        </Button>
    ) : (
        <Button
            type="button"
            variant="outline"
            nativeButton={false}
            render={<a href={href} target="_blank" rel="noopener" />}
        >
            <PrinterIcon /> {t("printInvoice")}
        </Button>
    );
}

export function StatusBadge({ status }: { status: OrderStatus }) {
    const t = useTranslations("orders");
    return (
        <Badge variant={STATUS_TONE[status]}>{t(`statuses.${status}`)}</Badge>
    );
}

export function StatusDot({
    status,
    className,
}: {
    status: OrderStatus;
    className?: string;
}) {
    return (
        <span
            aria-hidden
            className={cn(
                "size-2 shrink-0 rounded-full",
                toneFill[STATUS_TONE[status]],
                className,
            )}
        />
    );
}

export function PaymentBadge({
    status,
    method,
}: {
    status: PaymentStatus;
    method?: string | null;
}) {
    const t = useTranslations("orders");
    return (
        <Badge variant={PAYMENT_TONE[status]}>
            {t(`payment.${status}`)}
            {method && status === "pending" ? ` · ${method}` : ""}
        </Badge>
    );
}

/** "10:00–12:00", or the shop for a pickup without a time. */
export function SlotLabel({
    order,
    className,
}: {
    order: Pick<Order, "slot" | "fulfilment">;
    className?: string;
}) {
    const t = useTranslations("orders");
    return (
        <span
            className={cn(
                "inline-flex items-center gap-1 tabular-nums",
                className,
            )}
        >
            {order.fulfilment === "pickup" ? (
                <StoreIcon className="size-3.5" />
            ) : (
                <ClockIcon className="size-3.5" />
            )}
            {order.slot ? `${order.slot.from}–${order.slot.to}` : t("anyTime")}
        </span>
    );
}

/** "51 роза · 70 см · Красные · Коробка": a line spelled out; a mixed bouquet lists its flowers. */
export function lineText(
    line: Pick<OrderLine, "name" | "details" | "quantity">,
    locale: ContentLocale,
) {
    const parts = [pick(line.name, locale)];
    if (line.details?.flowers) {
        // The mixed bouquet: "Роза красная 50 см × 5, Хризантема × 4 · Крафт".
        parts.push(
            line.details.flowers
                .map(
                    (f) =>
                        `${pick(f.name, locale)}${f.stem_option ? ` ${pick(f.stem_option, locale)}` : ""} × ${f.stems}`,
                )
                .join(", "),
        );
        if (line.details.packaging)
            parts.push(pick(line.details.packaging, locale));
    } else if (line.details) {
        parts.push(`${line.details.stems}`);
        if (line.details.stem_option)
            parts.push(pick(line.details.stem_option, locale));
        if (line.details.color)
            parts.push(pick(line.details.color.name, locale));
        if (line.details.packaging)
            parts.push(pick(line.details.packaging, locale));
    }
    return `${line.quantity > 1 ? `${line.quantity} × ` : ""}${parts.join(" · ")}`;
}

/** A partner's (wholesale) order. */
export function WholesaleMark() {
    const t = useTranslations("orders");
    return (
        <Badge variant="info" className="px-1.5">
            {t("wholesaleShort")}
        </Badge>
    );
}

/** Who receives it: the recipient, else the customer. */
export function recipientOf(order: Pick<Order, "recipient" | "customer">) {
    return {
        name: order.recipient.name || order.customer.name,
        phone: formatPhone(order.recipient.phone || order.customer.phone),
    };
}

/**
 * Cancelling asks why (the reason stays on the order) and, when the order took flowers off the stock, what becomes
 * of them: put back on the shelf or written off.
 */
export function CancelDialog({
    order,
    pending,
    onClose,
    onConfirm,
}: {
    order: Pick<Order, "number" | "has_stock"> | null;
    pending: boolean;
    onClose: () => void;
    onConfirm: (reason: string, stock?: CancelStock) => void;
}) {
    const t = useTranslations("orders");
    const tc = useTranslations("common");
    const [reason, setReason] = useState("");
    const [stock, setStock] = useState<CancelStock | null>(null);
    const askStock = !!order?.has_stock;
    const ready = !!reason.trim() && (!askStock || stock !== null);

    return (
        <FormDialog
            open={order !== null}
            onClose={onClose}
            title={t("cancelTitle", { number: order?.number ?? "" })}
            description={t("cancelText")}
            onSubmit={() =>
                ready &&
                onConfirm(
                    reason.trim(),
                    askStock ? (stock ?? undefined) : undefined,
                )
            }
            footer={
                <>
                    <Button type="button" variant="outline" onClick={onClose}>
                        {tc("cancel")}
                    </Button>
                    <Button
                        type="submit"
                        variant="destructive"
                        disabled={pending || !ready}
                    >
                        {t("cancelOrder")}
                    </Button>
                </>
            }
        >
            <TextField
                label={t("cancelReason")}
                name="reason"
                value={reason}
                onChange={setReason}
                placeholder={t("cancelReasonPlaceholder")}
                maxLength={255}
                autoFocus
            />
            <div className="flex flex-wrap gap-1.5">
                {(
                    [
                        "changedMind",
                        "noAnswer",
                        "outOfStock",
                        "duplicate",
                    ] as const
                ).map((key) => (
                    <button
                        key={key}
                        type="button"
                        onClick={() => setReason(t(`cancelReasons.${key}`))}
                        className="rounded-full border bg-card px-3 py-1 text-sm hover:bg-muted"
                    >
                        {t(`cancelReasons.${key}`)}
                    </button>
                ))}
            </div>
            {askStock && (
                <div
                    role="radiogroup"
                    aria-label={t("cancelStock")}
                    className="flex flex-col gap-2"
                >
                    <div className="flex flex-col">
                        <span className="text-sm font-medium">
                            {t("cancelStock")}
                        </span>
                        <span className="type-meta">
                            {t("cancelStockHint")}
                        </span>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                        {(
                            [
                                [
                                    "return",
                                    PackageOpenIcon,
                                    t("cancelStockReturn"),
                                    t("cancelStockReturnHint"),
                                ],
                                [
                                    "write_off",
                                    Trash2Icon,
                                    t("cancelStockWriteOff"),
                                    t("cancelStockWriteOffHint"),
                                ],
                            ] as const
                        ).map(([value, Icon, label, hint]) => (
                            <button
                                key={value}
                                type="button"
                                role="radio"
                                aria-checked={stock === value}
                                onClick={() => setStock(value)}
                                className={cn(
                                    "flex items-start gap-2 rounded-lg border bg-card p-3 text-left text-sm transition-colors hover:bg-muted",
                                    stock === value &&
                                        "border-primary bg-primary/10 ring-1 ring-primary",
                                )}
                            >
                                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                                <span className="flex flex-col">
                                    <span className="font-medium">{label}</span>
                                    <span className="type-meta">{hint}</span>
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </FormDialog>
    );
}
