"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, startOfMonth } from "date-fns";
import { ArrowLeftRightIcon, BanknoteIcon, PrinterIcon, ReceiptTextIcon, Undo2Icon } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { ListPagination } from "@/components/data-list";
import { DateField } from "@/components/date-field";
import { DateRangeFilter } from "@/components/date-range-filter";
import { FormDialog } from "@/components/form-dialog";
import { type FieldErrors, SelectField, TextField, orNull } from "@/components/form-fields";
import { MoneyField } from "@/components/money-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCan } from "@/hooks/use-can";
import { useListParams } from "@/hooks/use-list-params";
import { ApiError, api } from "@/lib/api/client";
import type { Partner, PartnerAccount, Statement } from "@/lib/api/types";
import { date } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { InvoiceButton, StatusBadge } from "../../orders/order-bits";
import { PARTNERS_KEY } from "../use-partners";
import type { PartnerOptions } from "./partner-screen";

type AccountMeta = { payments: { current_page: number; last_page: number; total: number } };

/** The account: unpaid orders and a page of the money brought; refetched as the balance moves. */
function useAccount(partner: Partner, page = 1) {
    return useQuery({
        queryKey: [...PARTNERS_KEY, partner.id, "account", page, partner.balance?.owed, partner.balance?.open],
        queryFn: () => api<{ data: PartnerAccount; meta: AccountMeta }>(`/partners/${partner.id}/account?page=${page}`),
        placeholderData: (previous) => previous,
    });
}

/** The account tab: unpaid orders oldest first, and the money the partner brought, page by page. */
export function AccountSection({ partner }: { partner: Partner }) {
    return (
        <div className="flex flex-col gap-6">
            <StatementCard partner={partner} />
            <UnpaidOrders partner={partner} />
            <PaymentsCard partner={partner} />
        </div>
    );
}

/**
 * The money day by day for a period (this month by default, kept in the address): the balance at the start, each
 * delivered order and payment with the balance after it, the balance at the end; printed as a reconciliation statement.
 */
function StatementCard({ partner }: { partner: Partner }) {
    const t = useTranslations("partners");
    const can = useCan();
    const today = new Date();
    const { values, set } = useListParams({ from: format(startOfMonth(today), "yyyy-MM-dd"), to: format(today, "yyyy-MM-dd"), sort: "" });
    // The panel reads it in its own language; the printed statement takes the partner's.
    const locale = useLocale();
    const { data } = useQuery({
        queryKey: [...PARTNERS_KEY, partner.id, "statement", values.from, values.to, locale, partner.balance?.owed, partner.balance?.open],
        queryFn: async () => (await api<{ data: Statement }>(`/partners/${partner.id}/statement?from=${values.from}&to=${values.to}&locale=${locale}`)).data,
        placeholderData: keepPreviousData,
    });
    const print = `/print/partners/${partner.id}/statement?from=${values.from}&to=${values.to}&print=1`;
    const cell = "px-3 py-2 text-right tabular-nums";

    return (
        <Card className="gap-0 pb-0">
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-4">
                <div className="flex flex-col gap-1.5">
                    <CardTitle className="type-section-title flex items-center gap-2">
                        <ArrowLeftRightIcon className="size-4" /> {t("movement")}
                    </CardTitle>
                    <CardDescription>{t("movementText")}</CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <DateRangeFilter from={values.from} to={values.to} onChange={(range) => set(range)} />
                    <Button variant="outline" nativeButton={false} render={<a href={print} target="_blank" rel="noopener" />}>
                        <PrinterIcon /> {t("statement")}
                    </Button>
                </div>
            </CardHeader>
            <div className="overflow-x-auto border-t">
                <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                        <tr>
                            <th className="w-28 px-3 py-2 font-medium">{t("movementDate")}</th>
                            <th className="px-3 py-2 font-medium">{t("movementDocument")}</th>
                            <th className="w-32 px-3 py-2 text-right font-medium">{t("movementDebit")}</th>
                            <th className="w-32 px-3 py-2 text-right font-medium">{t("movementCredit")}</th>
                            <th className="w-32 px-3 py-2 text-right font-medium">{t("movementBalance")}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {data && (
                            <tr className="bg-muted/20">
                                <td className="px-3 py-2 tabular-nums">{date(data.from)}</td>
                                <td className="px-3 py-2 font-medium">{t("openingBalance")}</td>
                                <td className={cell} />
                                <td className={cell} />
                                <td className={cn(cell, "font-medium")}>
                                    <Balance value={data.opening} />
                                </td>
                            </tr>
                        )}
                        {data?.rows.map((row, i) => (
                            <tr key={i}>
                                <td className="px-3 py-2 tabular-nums">{date(row.date)}</td>
                                <td className="px-3 py-2">
                                    {row.kind === "order" && row.order_id && can("orders.view") ? (
                                        <Link href={`/orders/${row.order_id}`} className="hover:underline">
                                            {row.text}
                                        </Link>
                                    ) : (
                                        row.text
                                    )}
                                </td>
                                <td className={cell}>{row.debit ? formatMoney(row.debit) : ""}</td>
                                <td className={cn(cell, "text-status-success-foreground")}>{row.credit ? formatMoney(row.credit) : ""}</td>
                                <td className={cell}>
                                    <Balance value={row.balance} />
                                </td>
                            </tr>
                        ))}
                        {data && data.rows.length === 0 && (
                            <tr>
                                <td colSpan={5} className="type-meta px-3 py-4 text-center">
                                    {t("noMovement")}
                                </td>
                            </tr>
                        )}
                        {data && (
                            <tr className="bg-muted/20 font-medium">
                                <td className="px-3 py-2 tabular-nums">{date(data.to)}</td>
                                <td className="px-3 py-2">{t("closingBalance")}</td>
                                <td className={cell}>{formatMoney(data.debit)}</td>
                                <td className={cell}>{formatMoney(data.credit)}</td>
                                <td className={cell}>
                                    <Balance value={data.closing} />
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            {data && <p className="type-meta border-t px-4 py-2.5">{data.result}</p>}
        </Card>
    );
}

/** Positive: the partner owes; negative: paid ahead (shown as such, not as a minus). */
function Balance({ value }: { value: number }) {
    const t = useTranslations("partners");
    if (value === 0) return <>{formatMoney(0)}</>;
    return value > 0 ? <span>{formatMoney(value)}</span> : <span className="text-status-success-foreground">{t("advance", { sum: formatMoney(-value) })}</span>;
}

/** What is still to be paid, by order, with the day to pay by; each with its delivery note. */
export function UnpaidOrders({ partner }: { partner: Partner }) {
    const t = useTranslations("partners");
    const can = useCan();
    const { data } = useAccount(partner);
    const orders = data?.data.orders;

    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    <ReceiptTextIcon className="size-4" /> {t("unpaidOrders")}
                </CardTitle>
                <CardDescription>{partner.credit_limit === null ? t("accountNoCredit") : t("accountCredit", { days: partner.payment_days })}</CardDescription>
            </CardHeader>
            <CardContent>
                {orders?.length === 0 && <p className="type-meta">{t("noUnpaid")}</p>}
                {!!orders?.length && (
                    <div className="overflow-x-auto rounded-lg border">
                        <table className="w-full text-sm">
                            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                                <tr>
                                    <th className="px-3 py-2 font-medium">№</th>
                                    <th className="px-3 py-2 font-medium">{t("deliveryDate")}</th>
                                    <th className="px-3 py-2 font-medium">{t("orderStatus")}</th>
                                    <th className="px-3 py-2 text-right font-medium">{t("orderTotal")}</th>
                                    <th className="px-3 py-2 text-right font-medium">{t("left")}</th>
                                    <th className="px-3 py-2 font-medium">{t("dueOn")}</th>
                                    {can("orders.view") && <th className="w-10 px-3 py-2" />}
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {orders.map((order) => (
                                    <tr key={order.id}>
                                        <td className="px-3 py-2 font-semibold tabular-nums">
                                            {can("orders.view") ? (
                                                <Link href={`/orders/${order.id}`} className="hover:underline">
                                                    #{order.number}
                                                </Link>
                                            ) : (
                                                `#${order.number}`
                                            )}
                                        </td>
                                        <td className="px-3 py-2 tabular-nums">{date(order.delivery_date)}</td>
                                        <td className="px-3 py-2">
                                            <StatusBadge status={order.status} />
                                        </td>
                                        <td className="px-3 py-2 text-right tabular-nums">{formatMoney(order.total)}</td>
                                        <td className="px-3 py-2 text-right font-medium tabular-nums">{formatMoney(order.unpaid)}</td>
                                        <td className={cn("px-3 py-2 tabular-nums", order.overdue && "font-medium text-destructive")}>{order.due_on ? date(order.due_on) : t("notDelivered")}</td>
                                        {can("orders.view") && (
                                            <td className="px-1 py-1 text-right">
                                                <InvoiceButton orderId={order.id} iconOnly />
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

/** The money the partner brought, newest first, spread over orders by the server; a mistake is undone as a whole. */
function PaymentsCard({ partner }: { partner: Partner }) {
    const t = useTranslations("partners");
    const tc = useTranslations("common");
    const can = useCan();
    const locale = useLocale() as ContentLocale;
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);
    const [undoing, setUndoing] = useState<PartnerAccount["payments"][number] | null>(null);
    const { data } = useAccount(partner, page);
    const payments = data?.data.payments;
    const undo = useMutation({
        mutationFn: (id: number) => api(`/partners/${partner.id}/payments/${id}`, { method: "DELETE" }),
        onSuccess: () => {
            toast.success(t("paymentUndone"));
            setUndoing(null);
            queryClient.invalidateQueries({ queryKey: PARTNERS_KEY });
        },
        onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
    });

    return (
        <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
                <CardTitle className="type-section-title flex items-center gap-2">
                    <BanknoteIcon className="size-4" /> {t("paymentsHistory")}
                </CardTitle>
            </CardHeader>
            <CardContent className="pb-2">
                {payments?.length === 0 && <p className="type-meta pb-4">{t("noPayments")}</p>}
                <ul className="flex flex-col divide-y">
                    {payments?.map((payment) => (
                        <li key={payment.id} className="flex items-start gap-3 py-2">
                            <BanknoteIcon className="mt-0.5 size-4 text-muted-foreground" />
                            <span className="flex min-w-0 flex-1 flex-col">
                                <span className="text-sm">
                                    <span className="font-semibold tabular-nums">{formatMoney(payment.amount)}</span>
                                    <span className="text-muted-foreground">
                                        {" "}
                                        · {date(payment.paid_on)}
                                        {payment.method && ` · ${pick(payment.method.name, locale)}`}
                                    </span>
                                </span>
                                <span className="type-meta">
                                    {payment.orders.map((o) => `#${o.number ?? "—"} ${formatMoney(o.amount)}`).join(", ")}
                                    {payment.received_by && ` · ${payment.received_by.name}`}
                                    {payment.note && ` · ${payment.note}`}
                                </span>
                            </span>
                            {can("partners.payments") && (
                                <Button type="button" size="sm" variant="ghost" onClick={() => setUndoing(payment)}>
                                    <Undo2Icon /> {t("undoPayment")}
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            </CardContent>
            {data && data.meta.payments.total > 0 && <ListPagination meta={{ ...data.meta.payments, per_page: 20 }} onPage={setPage} noun={t("paymentsNoun")} />}

            <ConfirmDelete
                open={undoing !== null}
                onOpenChange={(open) => !open && setUndoing(null)}
                title={t("undoTitle", { sum: undoing ? formatMoney(undoing.amount) : "" })}
                description={t("undoText")}
                pending={undo.isPending}
                onConfirm={() => undoing && undo.mutate(undoing.id)}
                actionLabel={t("undoPayment")}
            />
        </Card>
    );
}

/** Money brought: by default all that is owed (delivered orders), up to all that is awaited. */
export function ReceiveDialog({ partner, due, methods, onClose }: { partner: Partner; due: number; methods: PartnerOptions["payment_methods"]; onClose: () => void }) {
    const t = useTranslations("partners");
    const tc = useTranslations("common");
    const locale = useLocale() as ContentLocale;
    const queryClient = useQueryClient();
    const active = methods.filter((m) => m.is_active);
    const [amount, setAmount] = useState<number | null>(partner.balance?.owed || due);
    const [methodId, setMethodId] = useState<number | null>(active[0]?.id ?? null);
    const [paidOn, setPaidOn] = useState(format(new Date(), "yyyy-MM-dd"));
    const [note, setNote] = useState("");
    const [errors, setErrors] = useState<FieldErrors>({});
    const save = useMutation({
        mutationFn: () =>
            api(`/partners/${partner.id}/payments`, {
                method: "POST",
                body: JSON.stringify({ amount, payment_method_id: methodId, paid_on: paidOn, note: orNull(note) }),
            }),
        onSuccess: () => {
            toast.success(t("paymentReceived"));
            queryClient.invalidateQueries({ queryKey: PARTNERS_KEY });
            queryClient.invalidateQueries({ queryKey: ["orders"] });
            onClose();
        },
        onError: (error) => {
            if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors);
            else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
        },
    });

    return (
        <FormDialog
            open
            onClose={onClose}
            title={t("receiveTitle", { name: partner.name })}
            description={t("receiveText", { sum: formatMoney(due) })}
            onSubmit={() => {
                setErrors({});
                save.mutate();
            }}
            footer={
                <>
                    <Button type="button" variant="outline" onClick={onClose}>
                        {tc("cancel")}
                    </Button>
                    <Button type="submit" disabled={save.isPending || !amount}>
                        {t("receivePayment")}
                    </Button>
                </>
            }
        >
            <div className="grid gap-4 sm:grid-cols-2">
                <MoneyField label={t("amount")} name="amount" value={amount} onChange={setAmount} errors={errors} />
                <DateField label={t("paidOn")} name="paid_on" value={paidOn} onChange={(value) => value && setPaidOn(value)} errors={errors} />
                <SelectField
                    label={t("paymentMethod")}
                    name="payment_method_id"
                    value={methodId ? String(methodId) : ""}
                    onChange={(value) => setMethodId(Number(value))}
                    options={active.map((m) => ({ value: String(m.id), label: pick(m.name, locale) }))}
                    errors={errors}
                    className="sm:col-span-2"
                />
                <TextField label={t("paymentNote")} name="note" value={note} onChange={setNote} errors={errors} maxLength={255} placeholder={t("paymentNotePlaceholder")} className="sm:col-span-2" />
            </div>
        </FormDialog>
    );
}
