"use client";

import { useQuery } from "@tanstack/react-query";
import { HandshakeIcon, SearchIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { FieldErrors } from "@/components/form-fields";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCan } from "@/hooks/use-can";
import { useDebounced } from "@/hooks/use-debounced";
import { api } from "@/lib/api/client";
import type { OrderPartner, PartnerCredit } from "@/lib/api/types";
import { formatPhone } from "@/lib/phone";
import { formatMoney } from "@/lib/money";

/** The partner a wholesale order is for: a search over active partners, with their group's percent. */
export function PartnerPicker({
    value,
    onChange,
    errors,
    fixed,
}: {
    value: OrderPartner | null;
    onChange: (partner: OrderPartner) => void;
    errors: FieldErrors;
    /** An order already placed: its partner stays. */
    fixed?: boolean;
}) {
    const t = useTranslations("orderForm");
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const search = useDebounced(text.trim());
    const { data, isFetching } = useQuery({
        queryKey: ["orders", "partners", search],
        queryFn: async () => (await api<{ data: OrderPartner[] }>(`/orders/partners?search=${encodeURIComponent(search)}`)).data,
        enabled: open,
        staleTime: 30_000,
    });

    return (
        <Field data-invalid={errors.partner_id ? true : undefined} className="sm:col-span-2">
            <FieldLabel>{t("partner")}</FieldLabel>
            <div className="flex flex-wrap items-center gap-3">
                {value && (
                    <span className="flex min-w-0 items-center gap-3 rounded-lg border bg-card px-3 py-2">
                        <HandshakeIcon className="size-4 shrink-0 text-muted-foreground" />
                        <span className="flex min-w-0 flex-col">
                            <span className="truncate font-medium">{value.name}</span>
                            <span className="type-meta">{[value.phone && formatPhone(value.phone), value.price_group].filter(Boolean).join(" · ")}</span>
                        </span>
                        {value.discount_percent > 0 && <Badge variant="info">−{value.discount_percent}%</Badge>}
                    </span>
                )}
                {!fixed && (
                    <Popover open={open} onOpenChange={setOpen}>
                        <PopoverTrigger render={<Button type="button" variant="outline" />}>
                            <SearchIcon /> {value ? t("changePartner") : t("choosePartner")}
                        </PopoverTrigger>
                        <PopoverContent className="w-96 p-0" align="start">
                            <div className="flex items-center gap-2 border-b px-3">
                                <SearchIcon className="size-4 text-muted-foreground" />
                                <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={t("searchPartner")} className="h-10 flex-1 bg-transparent text-sm outline-none" />
                            </div>
                            <div className="max-h-80 overflow-y-auto p-1">
                                {data?.length === 0 && !isFetching && <p className="type-meta p-4 text-center">{t("nothingFound")}</p>}
                                {data?.map((partner) => (
                                    <button
                                        key={partner.id}
                                        type="button"
                                        onClick={() => {
                                            onChange(partner);
                                            setOpen(false);
                                            setText("");
                                        }}
                                        className="flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-muted"
                                    >
                                        <span className="flex min-w-0 flex-1 flex-col">
                                            <span className="truncate text-sm font-medium">{partner.name}</span>
                                            <span className="type-meta">{[partner.phone && formatPhone(partner.phone), partner.price_group].filter(Boolean).join(" · ")}</span>
                                        </span>
                                        {partner.discount_percent > 0 && <Badge variant="info">−{partner.discount_percent}%</Badge>}
                                    </button>
                                ))}
                            </div>
                        </PopoverContent>
                    </Popover>
                )}
            </div>
            {errors.partner_id ? <p className="text-sm text-destructive">{errors.partner_id[0]}</p> : <p className="type-meta">{t("partnerHint")}</p>}
        </Field>
    );
}

/** The partner's account as this order would leave it: a warning past the limit or with money overdue. */
export function PartnerCreditCard({ credit }: { credit: PartnerCredit }) {
    const t = useTranslations("orderForm");
    const can = useCan();
    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    <HandshakeIcon className="size-4" />
                    {can("partners.view") ? (
                        <Link href={`/partners/${credit.id}`} className="hover:underline">
                            {credit.name}
                        </Link>
                    ) : (
                        credit.name
                    )}
                </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
                <Row label={t("partnerGroup")} value={credit.discount_percent ? `−${credit.discount_percent}%` : t("noDiscount")} />
                <Row label={t("partnerOwed")} value={formatMoney(credit.owed)} />
                {credit.overdue > 0 && <Row label={t("partnerOverdue")} value={formatMoney(credit.overdue)} danger />}
                <Row label={t("partnerOpen")} value={formatMoney(credit.open)} />
                <Row label={t("partnerLimit")} value={credit.credit_limit === null ? t("noCredit") : formatMoney(credit.credit_limit)} />
                {credit.credit_limit !== null && <Row label={t("partnerAfter")} value={formatMoney(credit.after)} danger={credit.over_limit} />}
                <p className="type-meta">{credit.payment_days ? t("payWithin", { days: credit.payment_days }) : t("payOnDelivery")}</p>
                {(credit.over_limit || credit.overdue > 0) && (
                    <Alert variant="warning">
                        <TriangleAlertIcon />
                        <AlertTitle>{credit.over_limit ? t("overLimit") : t("hasOverdue")}</AlertTitle>
                        <AlertDescription>{t("creditWarning")}</AlertDescription>
                    </Alert>
                )}
            </CardContent>
        </Card>
    );
}

function Row({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
    return (
        <div className="flex items-baseline justify-between gap-3">
            <span className="text-muted-foreground">{label}</span>
            <span className={danger ? "font-medium text-destructive tabular-nums" : "tabular-nums"}>{value}</span>
        </div>
    );
}
