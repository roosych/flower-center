import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ApiError, api } from "@/lib/api/client";
import type { Order, OrderStatus, PaymentStatus } from "@/lib/api/types";
import type { Tone } from "@/lib/tone";

export const ORDERS_KEY = ["orders"] as const;

/** The board's columns, in the order an order travels. Cancelled is kept off the board. */
export const BOARD_STATUSES = ["new", "confirmed", "ready", "delivered"] as const satisfies readonly OrderStatus[];
export const ORDER_STATUSES = [...BOARD_STATUSES, "cancelled"] as const satisfies readonly OrderStatus[];
export const ORDER_SOURCES = ["site", "phone", "instagram", "whatsapp", "shop"] as const;

export const STATUS_TONE: Record<OrderStatus, Tone> = {
    new: "info",
    confirmed: "neutral",
    ready: "live",
    delivered: "success",
    cancelled: "danger",
};

export const PAYMENT_TONE: Record<PaymentStatus, Tone> = {
    pending: "warning",
    paid: "success",
    failed: "danger",
    cancelled: "neutral",
    refunded: "neutral",
    partially_refunded: "warning",
};

/** The next step of an order, for the one-click button on its page. */
export function nextStatus(status: OrderStatus): OrderStatus | null {
    const index = (BOARD_STATUSES as readonly OrderStatus[]).indexOf(status);
    return index >= 0 && index < BOARD_STATUSES.length - 1 ? BOARD_STATUSES[index + 1] : null;
}

/**
 * Where an order may be moved (as OrderStatus::canMoveTo on the server): forward by any steps and back for a
 * mistake; a delivered one only back to "ready"; a cancelled one restored to any.
 */
export function canMoveTo(from: OrderStatus, to: OrderStatus) {
    if (from === to || to === "cancelled") return false;
    return from === "delivered" ? to === "ready" : true;
}

/** Money already taken for it (cash received, a partner's payment). */
export function paidAmount(order: Pick<Order, "payments" | "payment_status">) {
    if (!order.payments) return order.payment_status === "paid" ? 1 : 0;
    return order.payments.filter((p) => p.status === "paid" || p.status === "partially_refunded").reduce((sum, p) => sum + p.amount, 0);
}

/** Cancelled only before delivery and while no money was taken (there are no refunds yet). */
export function cancelBlock(order: Pick<Order, "status" | "payments" | "payment_status">): "delivered" | "paid" | "cancelled" | null {
    if (order.status === "cancelled") return "cancelled";
    if (order.status === "delivered") return "delivered";
    return paidAmount(order) > 0 ? "paid" : null;
}

export type CancelStock = "return" | "write_off";

/** Moves an order: the lists are refreshed, the order's page gets the answer. */
export function useChangeStatus() {
    const t = useTranslations("orders");
    const tc = useTranslations("common");
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ order, status, reason, stock }: { order: Pick<Order, "id">; status: OrderStatus; reason?: string; stock?: CancelStock }) =>
            api<{ data: Order }>(`/orders/${order.id}/status`, {
                method: "POST",
                body: JSON.stringify({ status, reason, stock }),
            }),
        onSuccess: ({ data }) => {
            queryClient.setQueryData([...ORDERS_KEY, data.id], data);
            toast.success(
                t("moved", {
                    number: data.number,
                    status: t(`statuses.${data.status}`),
                }),
            );
        },
        onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
        onSettled: () => queryClient.invalidateQueries({ queryKey: ORDERS_KEY }),
    });
}
