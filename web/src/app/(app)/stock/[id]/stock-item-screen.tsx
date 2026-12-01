"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArchiveIcon, BoxesIcon, ClipboardListIcon, HistoryIcon, LockIcon, PackageCheckIcon, PencilIcon, Trash2Icon, WalletIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyRow, ListFrame, ListPagination, ListTable, SkeletonRows, SummaryStrip } from "@/components/data-list";
import { ConfirmDelete } from "@/components/confirm-delete";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { STOCK_KEY, useUnit } from "@/components/stock-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCan } from "@/hooks/use-can";
import { ApiError, api, type Paginated } from "@/lib/api/client";
import type { StockItem, StockMovement } from "@/lib/api/types";
import { dateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { StockItemDialog } from "../stock-item-dialog";
import { Available } from "../stock-screen";

export function StockItemScreen({ id }: { id: string }) {
    return (
        <RequirePermission permission="stock.view">
            <ItemScreen id={id} />
        </RequirePermission>
    );
}

/** One stock item: how much there is, what holds it, and every movement with the quantity after it. */
function ItemScreen({ id }: { id: string }) {
    const t = useTranslations("stock");
    const tc = useTranslations("common");
    const can = useCan();
    const router = useRouter();
    const unit = useUnit();
    const [editing, setEditing] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const queryClient = useQueryClient();
    const { data: item } = useQuery({
        queryKey: [...STOCK_KEY, "item", id],
        queryFn: async () => (await api<{ data: StockItem }>(`/stock/items/${id}`)).data,
    });
    // Only one that never moved and nothing uses; otherwise the API says to hide it.
    const remove = useMutation({
        mutationFn: () => api(`/stock/items/${id}`, { method: "DELETE" }),
        onSuccess: () => {
            toast.success(t("itemDeleted"));
            queryClient.invalidateQueries({
                queryKey: [...STOCK_KEY, "items"],
            });
            router.push("/stock");
        },
        onError: (error) => {
            setDeleting(false);
            toast.error(error instanceof ApiError ? (Object.values(error.errors)[0]?.[0] ?? error.message) : tc("somethingWrong"));
        },
    });

    if (!item) return <PageSkeleton />;
    const manage = can("stock.manage");

    return (
        <div className="flex flex-col gap-6">
            <PageHeader
                back={{ href: "/stock", label: t("title") }}
                title={item.name}
                description={[t(`kinds.${item.kind}`), t(`units.${item.unit}`), item.sku].filter(Boolean).join(" · ")}
                meta={
                    !item.is_active && (
                        <Badge variant="neutral">
                            <ArchiveIcon /> {t("hidden")}
                        </Badge>
                    )
                }
                actions={
                    manage && (
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={() => setDeleting(true)}>
                                <Trash2Icon /> {t("deleteItem")}
                            </Button>
                            <Button onClick={() => setEditing(true)}>
                                <PencilIcon /> {t("editItem")}
                            </Button>
                        </div>
                    )
                }
            />

            <SummaryStrip
                items={[
                    {
                        label: t("onHand"),
                        value: unit(item.on_hand, item.unit),
                        icon: BoxesIcon,
                        tone: "neutral",
                        hint: t("onHandHint"),
                    },
                    {
                        label: t("reserved"),
                        value: unit(item.reserved, item.unit),
                        icon: LockIcon,
                        tone: "info",
                        hint: t("reservedHint"),
                    },
                    {
                        label: t("available"),
                        value: <Available item={item} className="text-xl" />,
                        icon: PackageCheckIcon,
                        tone: item.available < 0 ? "danger" : item.low ? "warning" : "success",
                        hint:
                            item.min_quantity != null
                                ? t("minHint", {
                                      value: unit(item.min_quantity, item.unit),
                                  })
                                : t("availableHint"),
                    },
                    {
                        label: t("cost"),
                        value: formatMoney(item.cost),
                        icon: WalletIcon,
                        tone: "neutral",
                        hint:
                            item.cost != null && item.on_hand > 0
                                ? t("worth", {
                                      sum: formatMoney(item.cost * item.on_hand),
                                  })
                                : t("costHint"),
                    },
                ]}
            />
            {item.note && <p className="rounded-xl border bg-card p-3 text-sm whitespace-pre-line">{item.note}</p>}

            <section className="flex flex-col gap-3">
                <h2 className="flex items-center gap-2 font-semibold">
                    <HistoryIcon className="size-4 text-muted-foreground" /> {t("history")}
                </h2>
                <Movements item={item} />
            </section>

            {editing && <StockItemDialog item={item} editable onClose={() => setEditing(false)} />}
            <ConfirmDelete
                open={deleting}
                onOpenChange={setDeleting}
                title={t("deleteItemTitle", { name: item.name })}
                description={t("deleteItemText")}
                pending={remove.isPending}
                onConfirm={() => remove.mutate()}
            />
        </div>
    );
}

function Movements({ item }: { item: StockItem }) {
    const t = useTranslations("stock");
    const unit = useUnit();
    const [page, setPage] = useState(1);
    const { data, isLoading } = useQuery({
        queryKey: [...STOCK_KEY, "movements", item.id, page],
        queryFn: () => api<Paginated<StockMovement>>(`/stock/items/${item.id}/movements?page=${page}`),
        placeholderData: keepPreviousData,
    });
    const columns = 5;

    return (
        <ListFrame>
            <ListTable>
                <TableHeader>
                    <tr>
                        <TableHead className="w-40">{t("when")}</TableHead>
                        <TableHead>{t("what")}</TableHead>
                        <TableHead className="w-32 text-right">{t("change")}</TableHead>
                        <TableHead className="w-32 text-right">{t("balance")}</TableHead>
                        <TableHead className="w-40">{t("by")}</TableHead>
                    </tr>
                </TableHeader>
                <TableBody>
                    {isLoading && <SkeletonRows columns={columns} />}
                    {data?.data.map((m) => (
                        <TableRow key={m.id}>
                            <TableCell className="tabular-nums text-sm">{dateTime(m.created_at)}</TableCell>
                            <TableCell className="text-sm">
                                {m.order ? (
                                    <Link href={`/orders/${m.order.id}`} className="font-medium hover:underline">
                                        {t(m.reason === "write_off" ? "orderWrittenOff" : m.quantity < 0 ? "orderTook" : "orderReturned", { number: m.order.number })}
                                    </Link>
                                ) : m.document ? (
                                    <Link href={`/stock/documents/${m.document.id}`} className="hover:underline">
                                        <span className="font-medium">
                                            {t(`types.${m.document.type}`)} №{m.document.id}
                                        </span>
                                        {(m.document.supplier || m.document.reason) && (
                                            <span className="text-muted-foreground"> · {m.document.supplier ?? (m.document.reason && t(`reasons.${m.document.reason}`))}</span>
                                        )}
                                    </Link>
                                ) : (
                                    t(`movementReasons.${m.reason}`)
                                )}
                            </TableCell>
                            <TableCell className={cn("text-right font-semibold tabular-nums", m.quantity > 0 ? "text-status-success-foreground" : "text-destructive")}>
                                {m.quantity > 0 ? "+" : "−"}
                                {unit(Math.abs(m.quantity), item.unit)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{unit(m.balance, item.unit)}</TableCell>
                            <TableCell className="text-sm text-muted-foreground">{m.user?.name ?? "—"}</TableCell>
                        </TableRow>
                    ))}
                    {data && data.data.length === 0 && <EmptyRow columns={columns} icon={ClipboardListIcon} title={t("noMovements")} description={t("noMovementsText")} />}
                </TableBody>
            </ListTable>
            {data && <ListPagination meta={data.meta} onPage={setPage} noun={t("movementsNoun")} />}
        </ListFrame>
    );
}
