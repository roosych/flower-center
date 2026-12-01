"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SearchXIcon, SendIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyRow, ListFrame, ListPagination, ListTable, ListToolbar, SkeletonRows } from "@/components/data-list";
import { FilterSelect } from "@/components/filter-select";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listQuery, useListParams } from "@/hooks/use-list-params";
import { useSearchBox } from "@/hooks/use-search-box";
import { api, type Paginated } from "@/lib/api/client";
import type { MessageLogEntry, MessageStatus } from "@/lib/api/types";
import { dateTime } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { CHANNEL_ICONS, MESSAGES_KEY } from "./messages-screen";

const TONE: Record<MessageStatus, "neutral" | "success" | "danger"> = { queued: "neutral", sent: "success", failed: "danger" };
const DEFAULTS = { search: "", channel: "all", status: "all" };

/** Every message: when, to whom, by which channel, the very text and what came of it. */
export function MessageLog() {
    const t = useTranslations("messages");
    const tc = useTranslations("common");
    const { values, set, page, setPage } = useListParams({ ...DEFAULTS, tab: "log", sort: "" });
    const [search, setSearch] = useSearchBox(values.search, (value) => set({ search: value }));
    const query = listQuery({ search: values.search, channel: values.channel, status: values.status }, { page });
    const { data, isLoading } = useQuery({
        queryKey: [...MESSAGES_KEY, "log", query],
        queryFn: () => api<Paginated<MessageLogEntry> & { meta: { failed: number } }>(`/messages/log?${query}`),
        placeholderData: keepPreviousData,
        refetchInterval: 15_000,
    });
    const filtered = values.search !== "" || values.channel !== "all" || values.status !== "all";
    const columns = 6;

    return (
        <div className="flex flex-col gap-3">
            {!!data?.meta.failed && values.status !== "failed" && (
                <Alert variant="danger">
                    <TriangleAlertIcon />
                    <AlertTitle className="flex items-center justify-between gap-3">
                        {t("log.failedWeek", { count: data.meta.failed })}
                        <Button size="sm" variant="outline" onClick={() => set({ status: "failed" })}>
                            {t("statuses.failed")}
                        </Button>
                    </AlertTitle>
                </Alert>
            )}
            <ListToolbar search={search} onSearch={setSearch} placeholder={t("log.search")}>
                <FilterSelect
                    label={t("log.channel")}
                    value={values.channel}
                    onChange={(channel) => set({ channel })}
                    options={[{ value: "all", label: t("log.anyChannel") }, ...(["sms", "whatsapp", "mail"] as const).map((c) => ({ value: c, label: t(`channels.${c}`) }))]}
                />
                <FilterSelect
                    label={t("log.status")}
                    value={values.status}
                    onChange={(status) => set({ status })}
                    options={[{ value: "all", label: t("log.anyStatus") }, ...(["sent", "queued", "failed"] as const).map((s) => ({ value: s, label: t(`statuses.${s}`) }))]}
                />
                {filtered && (
                    <Button variant="ghost" onClick={() => set(DEFAULTS)}>
                        {tc("resetFilters")}
                    </Button>
                )}
            </ListToolbar>
            <ListFrame>
                <ListTable>
                    <TableHeader>
                        <tr>
                            <TableHead className="w-36">{t("log.when")}</TableHead>
                            <TableHead className="w-48">{t("log.to")}</TableHead>
                            <TableHead className="w-44">{t("log.event")}</TableHead>
                            <TableHead>{t("log.text")}</TableHead>
                            <TableHead className="w-32">{t("log.status")}</TableHead>
                            <TableHead className="w-10" />
                        </tr>
                    </TableHeader>
                    <TableBody>
                        {isLoading && <SkeletonRows columns={columns} />}
                        {data?.data.map((entry) => {
                            const Icon = CHANNEL_ICONS[entry.channel];
                            return (
                                <TableRow key={entry.id}>
                                    <TableCell className="type-meta tabular-nums">{dateTime(entry.created_at)}</TableCell>
                                    <TableCell>
                                        <span className="flex items-center gap-1.5 text-sm">
                                            <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                                            <span className="truncate tabular-nums">{entry.channel === "mail" ? entry.recipient : formatPhone(entry.recipient)}</span>
                                        </span>
                                    </TableCell>
                                    <TableCell className="text-sm">
                                        <span className="flex flex-col">
                                            {entry.event ? t(`events.${entry.event}`) : "—"}
                                            <span className="type-meta">
                                                {entry.locale.toUpperCase()}
                                                {entry.about ? (
                                                    <>
                                                        {" · "}
                                                        <Link href={`/orders/${entry.about.id}`} className="hover:underline">
                                                            {t("log.order", { id: entry.about.id })}
                                                        </Link>
                                                    </>
                                                ) : (
                                                    ` · ${t("log.test")}${entry.sent_by?.name ? `, ${entry.sent_by.name}` : ""}`
                                                )}
                                            </span>
                                        </span>
                                    </TableCell>
                                    <TableCell className="max-w-96 text-sm whitespace-normal">
                                        {entry.subject && <span className="block font-medium">{entry.subject}</span>}
                                        <span className="line-clamp-2 whitespace-pre-line text-muted-foreground" title={entry.body}>
                                            {entry.body}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <span className="flex flex-col items-start gap-1">
                                            <Badge variant={TONE[entry.status]}>{t(`statuses.${entry.status}`)}</Badge>
                                            {entry.error && (
                                                <span className="type-meta line-clamp-2 text-destructive" title={entry.error}>
                                                    {entry.error}
                                                </span>
                                            )}
                                        </span>
                                    </TableCell>
                                    <TableCell />
                                </TableRow>
                            );
                        })}
                        {data && data.data.length === 0 && (
                            <EmptyRow
                                columns={columns}
                                icon={filtered ? SearchXIcon : SendIcon}
                                title={filtered ? tc("noMatch") : t("log.empty")}
                                description={filtered ? tc("noMatchText") : t("log.emptyText")}
                            />
                        )}
                    </TableBody>
                </ListTable>
                {data && data.meta.total > 0 && <ListPagination meta={data.meta} onPage={setPage} noun={t("log.noun")} />}
            </ListFrame>
        </div>
    );
}
