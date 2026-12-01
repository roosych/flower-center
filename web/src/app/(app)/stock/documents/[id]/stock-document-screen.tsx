"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Undo2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { ListFrame, ListTable } from "@/components/data-list";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { STOCK_KEY, useUnit } from "@/components/stock-picker";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { StockDocument } from "@/lib/api/types";
import { date, dateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { DOCUMENT_ICON, DocumentDetails } from "../../stock-screen";

export function StockDocumentScreen({ id }: { id: string }) {
    return (
        <RequirePermission permission="stock.view">
            <DocumentScreen id={id} />
        </RequirePermission>
    );
}

/** A posted document, as it was; a mistake is undone as a whole (its quantities go back). */
function DocumentScreen({ id }: { id: string }) {
    const t = useTranslations("stock");
    const tc = useTranslations("common");
    const can = useCan();
    const router = useRouter();
    const unit = useUnit();
    const queryClient = useQueryClient();
    const [undoing, setUndoing] = useState(false);
    const { data: doc } = useQuery({ queryKey: [...STOCK_KEY, "document", id], queryFn: async () => (await api<{ data: StockDocument }>(`/stock/documents/${id}`)).data });
    const undo = useMutation({
        mutationFn: () => api(`/stock/documents/${id}`, { method: "DELETE" }),
        onSuccess: () => {
            toast.success(t("undone"));
            queryClient.invalidateQueries({ queryKey: STOCK_KEY });
            router.push("/stock?view=documents");
        },
        onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
    });

    if (!doc) return <PageSkeleton />;
    const Icon = DOCUMENT_ICON[doc.type];
    const lines = doc.lines ?? [];
    const count = doc.type === "count";
    const receipt = doc.type === "receipt";

    return (
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
            <PageHeader
                back={{ href: "/stock?view=documents", label: t("title") }}
                title={
                    <span className="flex items-center gap-2">
                        <Icon className="size-6 text-muted-foreground" />
                        {t("documentTitle", { type: t(`types.${doc.type}`), number: doc.id, date: date(doc.date) })}
                    </span>
                }
                description={
                    <>
                        {(doc.source || doc.supplier || doc.reason || doc.note) && (
                            <>
                                <DocumentDetails doc={doc} /> ·{" "}
                            </>
                        )}
                        {t("postedBy", { name: doc.user?.name ?? "—", when: dateTime(doc.created_at) })}
                    </>
                }
                actions={
                    can("stock.manage") && (
                        <Button variant="outline" onClick={() => setUndoing(true)}>
                            <Undo2Icon /> {t("undo")}
                        </Button>
                    )
                }
            />

            <ListFrame>
                <ListTable>
                    <TableHeader>
                        <tr>
                            <TableHead>{t("item")}</TableHead>
                            {count && <TableHead className="w-32 text-right">{t("expected")}</TableHead>}
                            <TableHead className="w-32 text-right">{count ? t("found") : t("quantity")}</TableHead>
                            {count && <TableHead className="w-32 text-right">{t("difference")}</TableHead>}
                            {receipt && <TableHead className="w-32 text-right">{t("costEach")}</TableHead>}
                            {receipt && <TableHead className="w-32 text-right">{t("sum")}</TableHead>}
                        </tr>
                    </TableHeader>
                    <TableBody>
                        {lines.map((line) => (
                            <TableRow key={line.id}>
                                <TableCell>
                                    <Link href={`/stock/${line.stock_item_id}`} className="font-medium hover:underline">
                                        {line.name}
                                    </Link>
                                </TableCell>
                                {count && <TableCell className="text-right text-muted-foreground tabular-nums">{unit(line.expected ?? 0, line.unit)}</TableCell>}
                                <TableCell className="text-right tabular-nums">{unit(line.quantity, line.unit)}</TableCell>
                                {count && (
                                    <TableCell
                                        className={cn(
                                            "text-right font-semibold tabular-nums",
                                            (line.difference ?? 0) > 0 && "text-status-success-foreground",
                                            (line.difference ?? 0) < 0 && "text-destructive",
                                        )}
                                    >
                                        {!line.difference ? "0" : `${line.difference > 0 ? "+" : "−"}${Math.abs(line.difference)}`}
                                    </TableCell>
                                )}
                                {receipt && <TableCell className="text-right tabular-nums">{formatMoney(line.cost)}</TableCell>}
                                {receipt && <TableCell className="text-right tabular-nums">{line.cost != null ? formatMoney(line.cost * line.quantity) : "—"}</TableCell>}
                            </TableRow>
                        ))}
                    </TableBody>
                    {receipt && doc.total_cost != null && (
                        <TableFooter>
                            <TableRow>
                                <TableCell colSpan={3} className="text-right font-medium">
                                    {t("total")}
                                </TableCell>
                                <TableCell className="text-right font-semibold tabular-nums">{formatMoney(doc.total_cost)}</TableCell>
                            </TableRow>
                        </TableFooter>
                    )}
                </ListTable>
            </ListFrame>

            <ConfirmDelete
                open={undoing}
                onOpenChange={setUndoing}
                title={t("undoTitle", { type: t(`types.${doc.type}`), number: doc.id })}
                description={t("undoText")}
                pending={undo.isPending}
                onConfirm={() => undo.mutate()}
                actionLabel={t("undo")}
            />
        </div>
    );
}
