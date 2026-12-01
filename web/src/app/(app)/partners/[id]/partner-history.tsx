"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BanIcon, BanknoteIcon, CheckIcon, HistoryIcon, LockOpenIcon, PencilIcon, PlusIcon, SmartphoneIcon, Undo2Icon, UserRoundIcon, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ListPagination } from "@/components/data-list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, type Paginated } from "@/lib/api/client";
import type { Activity, Partner } from "@/lib/api/types";
import { dateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { toneSurface } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { PARTNERS_KEY } from "../use-partners";

type T = ReturnType<typeof useTranslations<"partners">>;

/** Fields shown with their values ("Срок оплаты: 7 → 14"); the rest only by name (an id says nothing). */
const SHOWN = new Set(["name", "voen", "address", "phone", "payment_days", "credit_limit", "type"]);
const LABELS: Record<string, string> = {
    name: "name",
    voen: "voen",
    type: "type",
    address: "address",
    note: "note",
    manager_id: "manager",
    price_group_id: "priceGroup",
    credit_limit: "creditLimit",
    payment_days: "paymentDays",
    phone: "ownerPhone",
    is_active: "historyFields.is_active",
    role: "historyFields.role",
};

/** What happened to the partner and who did it: its terms, standing, owner, money and devices. */
export function PartnerHistory({ partner }: { partner: Partner }) {
    const t = useTranslations("partners");
    const [page, setPage] = useState(1);
    const { data } = useQuery({
        queryKey: [...PARTNERS_KEY, partner.id, "history", page, partner.status, partner.balance?.owed],
        queryFn: () => api<Paginated<Activity>>(`/partners/${partner.id}/history?page=${page}`),
        placeholderData: keepPreviousData,
    });

    // An application from the app is logged twice: by the model (no one signed in yet) and by the sign-up itself.
    const entries = (data?.data ?? []).filter(
        (entry) =>
            !(
                entry.event === "created" &&
                entry.subject_type === "partner" &&
                !entry.causer &&
                data?.data.some((other) => other !== entry && other.event === "created" && other.subject_type === "partner" && other.causer)
            ),
    );

    return (
        <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
                <CardTitle className="type-section-title flex items-center gap-2">
                    <HistoryIcon className="size-4" /> {t("cardTabs.history")}
                </CardTitle>
            </CardHeader>
            <CardContent className="pb-2">
                {data?.data.length === 0 && <p className="type-meta pb-4">{t("noHistory")}</p>}
                <ol className="flex flex-col">
                    {entries.map((entry) => {
                        const { icon: Icon, text, tone, details } = describe(entry, t);
                        return (
                            <li key={entry.id} className="flex gap-3 border-b py-3 last:border-0">
                                <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground", tone)}>
                                    <Icon className="size-3.5" />
                                </span>
                                <span className="flex min-w-0 flex-col gap-0.5">
                                    <span className="text-sm">{text}</span>
                                    {details.map((line) => (
                                        <span key={line} className="type-meta break-words">
                                            {line}
                                        </span>
                                    ))}
                                    <span className="type-meta">
                                        {dateTime(entry.created_at)} · {entry.causer?.name ?? t("historySystem")}
                                    </span>
                                </span>
                            </li>
                        );
                    })}
                </ol>
            </CardContent>
            {data && <ListPagination meta={data.meta} onPage={setPage} noun={t("historyNoun")} />}
        </Card>
    );
}

function describe(entry: Activity, t: T): { icon: LucideIcon; text: string; tone?: string; details: string[] } {
    const after = entry.changes?.attributes ?? {};
    const before = entry.changes?.old ?? {};
    const owner = entry.subject_type === "partner_user";

    if (entry.description === "payment_received")
        return { icon: BanknoteIcon, text: t("history.paymentReceived", { sum: formatMoney(Number(after.payment_received)) }), tone: toneSurface.success, details: [] };
    if (entry.description === "payment_reverted") return { icon: Undo2Icon, text: t("history.paymentReverted", { sum: formatMoney(Number(before.payment_received)) }), details: [] };
    if (entry.description === "device_signed_out") return { icon: SmartphoneIcon, text: t("history.deviceSignedOut", { device: String(entry.properties?.device ?? "—") }), details: [] };
    if (entry.event === "created")
        return owner
            ? { icon: UserRoundIcon, text: t("history.ownerAdded", { name: String(after.name ?? entry.subject_name ?? "—") }), details: [] }
            : { icon: PlusIcon, text: after.status === "pending" ? t("history.applied") : t("history.created"), details: [] };

    if (typeof after.status === "string") {
        if (after.status === "blocked") return { icon: BanIcon, text: t("history.blocked"), tone: toneSurface.danger, details: after.blocked_reason ? [String(after.blocked_reason)] : [] };
        if (before.status === "blocked") return { icon: LockOpenIcon, text: t("history.unblocked"), details: [] };
        if (after.status === "active") return { icon: CheckIcon, text: t("history.approved"), tone: toneSurface.success, details: [] };
    }

    const fields = Object.keys(after).filter((field) => !["status", "blocked_reason", "approved_at", "approved_by"].includes(field) && LABELS[field]);
    return {
        icon: owner ? UserRoundIcon : PencilIcon,
        text: owner ? t("history.ownerChanged") : t("history.changed"),
        details: fields.map((field) => {
            const label = t(LABELS[field] as "name");
            return SHOWN.has(field) ? `${label}: ${show(field, before[field], t)} → ${show(field, after[field], t)}` : label;
        }),
    };
}

function show(field: string, value: unknown, t: T): string {
    if (value === null || value === undefined || value === "") return "—";
    if (field === "credit_limit") return formatMoney(Number(value));
    if (field === "phone") return formatPhone(String(value));
    if (field === "type") return t(`types.${value}` as "types.shop");
    return String(value);
}
