"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    BanIcon,
    BanknoteIcon,
    CalendarClockIcon,
    CheckIcon,
    LockOpenIcon,
    MessageCircleIcon,
    PhoneIcon,
    PlusIcon,
    ShieldAlertIcon,
    SmartphoneIcon,
    StickyNoteIcon,
    TrendingUpIcon,
    TriangleAlertIcon,
    WalletIcon,
    XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { SummaryStrip } from "@/components/data-list";
import { FormDialog } from "@/components/form-dialog";
import { type FieldErrors, TextField } from "@/components/form-fields";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/hooks/use-can";
import { useListParams } from "@/hooks/use-list-params";
import { ApiError, api } from "@/lib/api/client";
import type { Partner, PartnerDevice } from "@/lib/api/types";
import { date, relative } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { PARTNERS_KEY, PARTNER_TONE } from "../use-partners";
import { AccountSection, ReceiveDialog, UnpaidOrders } from "./partner-account";
import { PartnerFields } from "./partner-fields";
import { PartnerHistory } from "./partner-history";
import { PartnerOrders } from "./partner-orders";

export function PartnerScreen({ id }: { id: string }) {
    return (
        <RequirePermission permission="partners.view">
            <PartnerLoader id={id} />
        </RequirePermission>
    );
}

function PartnerLoader({ id }: { id: string }) {
    const isNew = id === "new";
    const partner = useQuery({ queryKey: [...PARTNERS_KEY, id], queryFn: async () => (await api<{ data: Partner }>(`/partners/${id}`)).data, enabled: !isNew });
    const options = useQuery({
        queryKey: [...PARTNERS_KEY, "options"],
        queryFn: async () => (await api<{ data: PartnerOptions }>("/partners/options")).data,
        staleTime: 60_000,
    });
    if ((!isNew && !partner.data) || !options.data) return <PageSkeleton />;

    return partner.data ? <PartnerCard key={partner.data.id} partner={partner.data} options={options.data} /> : <NewPartner options={options.data} />;
}

export interface PartnerOptions {
    managers: { id: number; name: string }[];
    price_groups: { id: number; name: string; discount_percent: number; is_default: boolean }[];
    payment_methods: { id: number; name: Partial<Record<"az" | "ru", string>>; is_active: boolean }[];
}

function NewPartner({ options }: { options: PartnerOptions }) {
    const t = useTranslations("partners");
    return (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
            <PageHeader back={{ href: "/partners", label: t("title") }} title={t("new")} description={t("newText")} />
            <PartnerFields partner={null} options={options} />
        </div>
    );
}

const TABS = ["overview", "orders", "account", "history", "settings"] as const;
type Tab = (typeof TABS)[number];

/**
 * A partner's card: who it is and where its money stands at the top, then tabs — what is going on now, its orders,
 * the account, the history, and its settings (edited rarely, so last).
 */
function PartnerCard({ partner, options }: { partner: Partner; options: PartnerOptions }) {
    const t = useTranslations("partners");
    const can = useCan();
    const { values, set } = useListParams({ tab: "overview", sort: "" });
    const tabs = TABS.filter((key) => key !== "orders" || can("orders.view"));
    const tab: Tab = (tabs as readonly string[]).includes(values.tab) ? (values.tab as Tab) : "overview";
    const [receiving, setReceiving] = useState(false);
    const balance = partner.balance;
    const due = (balance?.owed ?? 0) + (balance?.open ?? 0);
    const phone = partner.owner?.phone;

    return (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
            <PageHeader
                back={{ href: "/partners", label: t("title") }}
                title={partner.name}
                meta={
                    <>
                        <Badge variant={PARTNER_TONE[partner.status]}>{t(`statuses.${partner.status}`)}</Badge>
                        {partner.price_group && <Badge variant="neutral">{`${partner.price_group.name} · −${partner.price_group.discount_percent}%`}</Badge>}
                    </>
                }
                description={
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>{t(`types.${partner.type}`)}</span>
                        {partner.voen && <span className="tabular-nums">VÖEN {partner.voen}</span>}
                        {partner.owner && <span>{partner.owner.name}</span>}
                        {phone && (
                            <a href={`tel:${phone}`} className="inline-flex items-center gap-1 text-foreground tabular-nums hover:underline">
                                <PhoneIcon className="size-3.5" /> {formatPhone(phone)}
                            </a>
                        )}
                        {phone && (
                            <a href={`https://wa.me/${phone.replace("+", "")}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-foreground hover:underline">
                                <MessageCircleIcon className="size-3.5" /> WhatsApp
                            </a>
                        )}
                        {partner.manager && <span>{t("managedBy", { name: partner.manager.name })}</span>}
                    </span>
                }
                actions={
                    <>
                        {can("partners.payments") && due > 0 && (
                            <Button variant="outline" onClick={() => setReceiving(true)}>
                                <BanknoteIcon /> {t("receivePayment")}
                            </Button>
                        )}
                        {partner.status === "active" && can("orders.create") && (
                            <Button nativeButton={false} render={<Link href={`/orders/new?kind=wholesale&partner=${partner.id}`} />}>
                                <PlusIcon /> {t("newOrder")}
                            </Button>
                        )}
                    </>
                }
            >
                {balance && partner.stats && (
                    <SummaryStrip
                        items={[
                            {
                                label: t("owed"),
                                value: formatMoney(balance.owed),
                                icon: balance.overdue > 0 ? TriangleAlertIcon : WalletIcon,
                                tone: balance.overdue > 0 ? "danger" : balance.owed > 0 ? "warning" : "neutral",
                                hint:
                                    balance.overdue > 0
                                        ? t("overdueSum", { sum: formatMoney(balance.overdue) })
                                        : partner.credit_limit === null
                                          ? t("accountNoCredit")
                                          : t("accountCredit", { days: partner.payment_days }),
                            },
                            {
                                label: t("available"),
                                value: balance.available === null ? t("noCreditShort") : formatMoney(balance.available),
                                icon: WalletIcon,
                                tone: balance.available !== null && balance.available < 0 ? "danger" : "neutral",
                                hint: partner.credit_limit !== null ? t("limitHint", { sum: formatMoney(partner.credit_limit) }) : undefined,
                            },
                            { label: t("openOrders"), value: formatMoney(balance.open), icon: CalendarClockIcon, tone: "info" },
                            {
                                label: t("monthTotal"),
                                value: formatMoney(partner.stats.month_total),
                                icon: TrendingUpIcon,
                                tone: "success",
                                hint: partner.stats.last_order_on ? t("ordersStat", { count: partner.stats.orders_count, date: date(partner.stats.last_order_on) }) : t("noOrdersYet"),
                            },
                        ]}
                    />
                )}
                <Tabs value={tab} onValueChange={(next) => set({ tab: String(next) })}>
                    <TabsList className="max-w-full overflow-x-auto [scrollbar-width:none]">
                        {tabs.map((key) => (
                            <TabsTrigger key={key} value={key}>
                                {t(`cardTabs.${key}`)}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
            </PageHeader>

            {tab === "overview" && (
                <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                    <div className="flex min-w-0 flex-col gap-6">
                        {can("orders.view") && <PartnerOrders partner={partner} upcoming onAll={() => set({ tab: "orders" })} />}
                        <UnpaidOrders partner={partner} />
                    </div>
                    <div className="flex flex-col gap-6">
                        <StatusCard partner={partner} editable={can("partners.manage")} />
                        <NoteCard partner={partner} onEdit={() => set({ tab: "settings" })} />
                    </div>
                </div>
            )}
            {tab === "orders" && <PartnerOrders partner={partner} />}
            {tab === "account" && <AccountSection partner={partner} />}
            {tab === "history" && <PartnerHistory partner={partner} />}
            {tab === "settings" && (
                <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                    <PartnerFields partner={partner} options={options} />
                    <div className="flex flex-col gap-6">
                        <DevicesCard partner={partner} editable={can("partners.manage")} />
                    </div>
                </div>
            )}

            {receiving && <ReceiveDialog partner={partner} due={due} methods={options.payment_methods} onClose={() => setReceiving(false)} />}
        </div>
    );
}

/** The team's note and the terms in one line: what to keep in mind when talking to this partner. */
function NoteCard({ partner, onEdit }: { partner: Partner; onEdit: () => void }) {
    const t = useTranslations("partners");
    const can = useCan();
    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    <StickyNoteIcon className="size-4" /> {t("note")}
                </CardTitle>
                <CardDescription>
                    {partner.price_group ? t("termsGroup", { name: partner.price_group.name, percent: partner.price_group.discount_percent }) : t("noGroup")}
                    {" · "}
                    {partner.credit_limit === null ? t("accountNoCredit") : t("termsCredit", { sum: formatMoney(partner.credit_limit), days: partner.payment_days })}
                </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
                {partner.note ? <p className="text-sm whitespace-pre-line">{partner.note}</p> : <p className="type-meta">{t("noNote")}</p>}
                {partner.address && (
                    <p className="type-meta">
                        {t("address")}: {partner.address}
                    </p>
                )}
                {can("partners.manage") && (
                    <Button type="button" variant="link" className="h-auto w-fit p-0" onClick={onEdit}>
                        {t("editSettings")}
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}

/** Where the partner stands, and the way on: approve or turn down an application, block, unblock. */
function StatusCard({ partner, editable }: { partner: Partner; editable: boolean }) {
    const t = useTranslations("partners");
    const tc = useTranslations("common");
    const router = useRouter();
    const queryClient = useQueryClient();
    const [blocking, setBlocking] = useState(false);
    const [rejecting, setRejecting] = useState(false);
    const [reason, setReason] = useState("");
    const [errors, setErrors] = useState<FieldErrors>({});

    const act = useMutation({
        mutationFn: ({ action, body }: { action: "approve" | "block" | "unblock" | "reject"; body?: object }) =>
            action === "reject"
                ? api(`/partners/${partner.id}`, { method: "DELETE" })
                : api<{ data: Partner }>(`/partners/${partner.id}/${action}`, { method: "POST", body: JSON.stringify(body ?? {}) }),
        onSuccess: (_, { action }) => {
            toast.success(t(({ approve: "approved", block: "blocked", unblock: "unblocked", reject: "rejected" } as const)[action]));
            queryClient.invalidateQueries({ queryKey: PARTNERS_KEY });
            setBlocking(false);
            if (action === "reject") router.push("/partners");
        },
        onError: (error) => {
            if (error instanceof ApiError && error.errors.reason) setErrors(error.errors);
            else toast.error(error instanceof ApiError ? (Object.values(error.errors)[0]?.[0] ?? error.message) : tc("somethingWrong"));
        },
    });

    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    {t("status")} <Badge variant={PARTNER_TONE[partner.status]}>{t(`statuses.${partner.status}`)}</Badge>
                </CardTitle>
                <CardDescription>
                    {partner.status === "pending" && t("pendingInfo", { date: date(partner.created_at) })}
                    {partner.status !== "pending" && partner.approved_at && t("approvedInfo", { date: date(partner.approved_at), by: partner.approved_by?.name ?? "none" })}
                </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
                {partner.status === "blocked" && (
                    <Alert variant="danger">
                        <ShieldAlertIcon />
                        <AlertTitle>{t("blockedAlert", { reason: partner.blocked_reason ?? "—" })}</AlertTitle>
                    </Alert>
                )}
                {editable && (
                    <div className="flex flex-wrap gap-2">
                        {partner.status === "pending" && (
                            <>
                                <Button type="button" onClick={() => act.mutate({ action: "approve" })} disabled={act.isPending}>
                                    <CheckIcon /> {t("approve")}
                                </Button>
                                <Button type="button" variant="outline" onClick={() => setRejecting(true)}>
                                    <XIcon /> {t("reject")}
                                </Button>
                            </>
                        )}
                        {partner.status === "active" && (
                            <Button type="button" variant="outline" onClick={() => setBlocking(true)}>
                                <BanIcon /> {t("block")}
                            </Button>
                        )}
                        {partner.status === "blocked" && (
                            <Button type="button" variant="outline" onClick={() => act.mutate({ action: "unblock" })} disabled={act.isPending}>
                                <LockOpenIcon /> {t("unblock")}
                            </Button>
                        )}
                    </div>
                )}
            </CardContent>

            {blocking && (
                <FormDialog
                    open
                    onClose={() => setBlocking(false)}
                    title={t("blockTitle", { name: partner.name })}
                    description={t("blockText")}
                    onSubmit={() => {
                        setErrors({});
                        act.mutate({ action: "block", body: { reason } });
                    }}
                    footer={
                        <>
                            <Button type="button" variant="outline" onClick={() => setBlocking(false)}>
                                {tc("cancel")}
                            </Button>
                            <Button type="submit" variant="destructive" disabled={act.isPending}>
                                {t("block")}
                            </Button>
                        </>
                    }
                >
                    <TextField
                        label={t("blockReason")}
                        name="reason"
                        value={reason}
                        onChange={setReason}
                        errors={errors}
                        required
                        maxLength={255}
                        placeholder={t("blockReasonPlaceholder")}
                        autoFocus
                    />
                </FormDialog>
            )}
            <ConfirmDelete
                open={rejecting}
                onOpenChange={setRejecting}
                title={t("rejectTitle", { name: partner.name })}
                description={t("rejectText")}
                pending={act.isPending}
                onConfirm={() => act.mutate({ action: "reject" })}
                actionLabel={t("reject")}
            />
        </Card>
    );
}

/** The devices the owner is signed in on; one can be signed out (a lost phone). */
function DevicesCard({ partner, editable }: { partner: Partner; editable: boolean }) {
    const t = useTranslations("partners");
    const tc = useTranslations("common");
    const queryClient = useQueryClient();
    const key = [...PARTNERS_KEY, partner.id, "devices"];
    const { data } = useQuery({ queryKey: key, queryFn: async () => (await api<{ data: PartnerDevice[] }>(`/partners/${partner.id}/devices`)).data });
    const signOut = useMutation({
        mutationFn: (token: number) => api(`/partners/${partner.id}/devices/${token}`, { method: "DELETE" }),
        onSuccess: () => {
            toast.success(t("signedOut"));
            queryClient.invalidateQueries({ queryKey: key });
        },
        onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
    });

    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    <SmartphoneIcon className="size-4" /> {t("devices")}
                </CardTitle>
                <CardDescription>{t("devicesText")}</CardDescription>
            </CardHeader>
            <CardContent>
                {data?.length === 0 && <p className="type-meta">{t("noDevices")}</p>}
                <ul className="flex flex-col divide-y">
                    {data?.map((device) => (
                        <li key={device.id} className="flex items-center gap-3 py-2">
                            <span className="flex min-w-0 flex-1 flex-col">
                                <span className="truncate text-sm font-medium">{device.name}</span>
                                <span className="type-meta">
                                    {device.person} · {device.last_used_at ? t("lastUsed", { when: relative(device.last_used_at) }) : t("neverUsed", { when: relative(device.created_at) })}
                                </span>
                            </span>
                            {editable && (
                                <Button type="button" size="sm" variant="ghost" onClick={() => signOut.mutate(device.id)} disabled={signOut.isPending}>
                                    {t("signOut")}
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            </CardContent>
        </Card>
    );
}
