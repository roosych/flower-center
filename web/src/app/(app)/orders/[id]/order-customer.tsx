"use client";

import { useQuery } from "@tanstack/react-query";
import { TriangleAlertIcon, UserRoundCheckIcon, UserRoundPlusIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useCan } from "@/hooks/use-can";
import { api } from "@/lib/api/client";
import type { CustomerHint } from "@/lib/api/types";
import { date } from "@/lib/format";
import { cn } from "@/lib/utils";

const COMPLETE = /^\+994\d{9}$/;

/**
 * Who is calling, once the phone is typed in full: a returning customer (how many orders, the last one, a link to the
 * card), their warning for staff, or a new one. Fills in the name of a known customer when it is still empty.
 */
export function OrderCustomer({ phone, name, onName, className }: { phone: string; name: string; onName: (name: string) => void; className?: string }) {
    const t = useTranslations("customers");
    const can = useCan();
    const complete = COMPLETE.test(phone);
    const { data, isFetched } = useQuery({
        queryKey: ["orders", "customer", phone],
        queryFn: async () => (await api<{ data: CustomerHint | null }>(`/orders/customer?phone=${encodeURIComponent(phone)}`)).data,
        enabled: complete,
        staleTime: 30_000,
    });
    const known = complete && data ? data : null;

    useEffect(() => {
        if (known && name.trim() === "") onName(known.name);
        // Only when a customer is found; typing the name afterwards is the person's own.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [known?.id]);

    if (!complete || !isFetched) return null;

    return (
        <div className={cn("flex flex-col gap-2", className)}>
            <p className="type-meta flex flex-wrap items-center gap-1.5">
                {known ? <UserRoundCheckIcon className="size-3.5 text-status-success" /> : <UserRoundPlusIcon className="size-3.5" />}
                {known ? (known.orders_count > 0 && known.last_order_on ? t("hintReturning", { count: known.orders_count, date: date(known.last_order_on) }) : t("hintKnown")) : t("hintNew")}
                {known && can("customers.view") && (
                    <Link href={`/customers/${known.id}`} target="_blank" className="text-foreground underline-offset-2 hover:underline">
                        {t("openCard")} →
                    </Link>
                )}
            </p>
            {known?.alert && (
                <p className="flex items-start gap-2 rounded-lg border border-status-warning/40 bg-status-warning-muted px-3 py-2 text-sm text-status-warning-foreground">
                    <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" /> {known.alert}
                </p>
            )}
        </div>
    );
}
