"use client";

import { useQuery } from "@tanstack/react-query";
import { BellIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCan } from "@/hooks/use-can";
import { api } from "@/lib/api/client";
import type { MessageLogEntry, Order } from "@/lib/api/types";
import { dateTime } from "@/lib/format";
import { CHANNEL_ICONS } from "../../messages/messages-screen";
import { ORDERS_KEY } from "../use-orders";

const TONE = { queued: "neutral", sent: "success", failed: "danger" } as const;

/** What the customer was told about this order: which event, by which channel, and whether it went. */
export function OrderMessagesCard({ order }: { order: Order }) {
    const t = useTranslations("messages");
    const can = useCan();
    const { data } = useQuery({
        queryKey: [...ORDERS_KEY, order.id, "messages", order.status],
        queryFn: async () => (await api<{ data: MessageLogEntry[] }>(`/orders/${order.id}/messages`)).data,
        refetchInterval: (query) => (query.state.data?.some((m) => m.status === "queued") ? 5_000 : false),
    });

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="type-section-title flex items-center gap-2">
                    <BellIcon className="size-4" /> {t("title")}
                </CardTitle>
                {can("messages.view") && (
                    <Link href="/messages" className="type-meta hover:underline">
                        {t("orderSettings")} →
                    </Link>
                )}
            </CardHeader>
            <CardContent>
                {data?.length === 0 && <p className="type-meta">{t("orderNone")}</p>}
                <ol className="flex flex-col gap-2.5 text-sm">
                    {data?.map((m) => {
                        const Icon = CHANNEL_ICONS[m.channel];
                        return (
                            <li key={m.id} className="flex flex-col gap-0.5">
                                <span className="flex items-center gap-1.5">
                                    <Icon className="size-3.5 text-muted-foreground" />
                                    {m.event ? t(`events.${m.event}`) : t(`channels.${m.channel}`)}
                                    <Badge variant={TONE[m.status]}>{t(`statuses.${m.status}`)}</Badge>
                                </span>
                                <span className="type-meta line-clamp-2 whitespace-pre-line" title={m.body}>
                                    {m.body}
                                </span>
                                {m.error && <span className="type-meta text-destructive">{m.error}</span>}
                                <span className="type-meta">
                                    {dateTime(m.created_at)} · {t(`channels.${m.channel}`)} · {m.recipient}
                                </span>
                            </li>
                        );
                    })}
                </ol>
            </CardContent>
        </Card>
    );
}
