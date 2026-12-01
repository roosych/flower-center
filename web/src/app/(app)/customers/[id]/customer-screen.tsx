"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    CalendarCheckIcon,
    CalendarPlusIcon,
    ClipboardListIcon,
    HistoryIcon,
    MailIcon,
    MapPinIcon,
    MessageCircleIcon,
    PhoneIcon,
    PlusIcon,
    ShoppingBagIcon,
    Trash2Icon,
    TriangleAlertIcon,
    UserRoundIcon,
    WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { ClickableRow, EmptyRow, ListFrame, ListPagination, ListTable, SkeletonRows, SummaryStrip } from "@/components/data-list";
import { type FieldErrors, SelectField, TextField, orNull } from "@/components/form-fields";
import { PageHeader } from "@/components/page-header";
import { PhoneField } from "@/components/phone-field";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useCan } from "@/hooks/use-can";
import { ApiError, api, type Paginated } from "@/lib/api/client";
import type { Activity, Customer, Order } from "@/lib/api/types";
import { date, dateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { type ContentLocale } from "@/lib/translations";
import { InvoiceButton, PaymentBadge, SlotLabel, StatusBadge, lineText } from "../../orders/order-bits";
import { ORDERS_KEY } from "../../orders/use-orders";
import { CUSTOMERS_KEY } from "../use-customers";

type Address = { address: string; times: number; last_on: string };
type CustomerCard = { data: Customer; meta: { addresses: Address[] } };

export function CustomerScreen({ id }: { id: string }) {
    return (
        <RequirePermission permission="customers.view">
            <CustomerLoader id={id} />
        </RequirePermission>
    );
}

function CustomerLoader({ id }: { id: string }) {
    const isNew = id === "new";
    const card = useQuery({ queryKey: [...CUSTOMERS_KEY, id], queryFn: () => api<CustomerCard>(`/customers/${id}`), enabled: !isNew });
    if (isNew) return <NewCustomer />;
    if (!card.data) return <PageSkeleton />;

    return <CustomerView key={card.data.data.id} customer={card.data.data} addresses={card.data.meta.addresses} />;
}

function NewCustomer() {
    const t = useTranslations("customers");
    return (
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
            <PageHeader back={{ href: "/customers", label: t("title") }} title={t("newTitle")} description={t("newText")} />
            <CustomerFields customer={null} />
        </div>
    );
}

/**
 * A customer's card: who it is and how to reach them, what they bought, then their orders beside the card to edit,
 * where flowers were taken and what was changed.
 */
function CustomerView({ customer, addresses }: { customer: Customer; addresses: Address[] }) {
    const t = useTranslations("customers");
    const tc = useTranslations("common");
    const can = useCan();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [deleting, setDeleting] = useState(false);
    const stats = customer.stats;
    const remove = useMutation({
        mutationFn: () => api(`/customers/${customer.id}`, { method: "DELETE" }),
        onSuccess: () => {
            toast.success(t("deleted"));
            queryClient.invalidateQueries({ queryKey: CUSTOMERS_KEY });
            router.replace("/customers");
        },
        onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
    });
    const orderHref = `/orders/new?${new URLSearchParams({ phone: customer.phone, name: customer.name })}`;

    return (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
            <PageHeader
                back={{ href: "/customers", label: t("title") }}
                title={customer.name}
                meta={customer.locale && <Badge variant="neutral">{t(`locales.${customer.locale}`)}</Badge>}
                description={
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <a href={`tel:${customer.phone}`} className="inline-flex items-center gap-1 text-foreground tabular-nums hover:underline">
                            <PhoneIcon className="size-3.5" /> {formatPhone(customer.phone)}
                        </a>
                        <a href={`https://wa.me/${customer.phone.replace("+", "")}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-foreground hover:underline">
                            <MessageCircleIcon className="size-3.5" /> WhatsApp
                        </a>
                        {customer.email && (
                            <a href={`mailto:${customer.email}`} className="inline-flex items-center gap-1 text-foreground hover:underline">
                                <MailIcon className="size-3.5" /> {customer.email}
                            </a>
                        )}
                    </span>
                }
                actions={
                    <>
                        {can("customers.manage") && stats?.orders_count === 0 && (
                            <Button variant="ghost" className="text-destructive" onClick={() => setDeleting(true)}>
                                <Trash2Icon /> {t("delete")}
                            </Button>
                        )}
                        {can("orders.create") && (
                            <Button nativeButton={false} render={<Link href={orderHref} />}>
                                <PlusIcon /> {t("newOrder")}
                            </Button>
                        )}
                    </>
                }
            >
                {stats && (
                    <SummaryStrip
                        items={[
                            { label: t("statOrders"), value: stats.orders_count, icon: ShoppingBagIcon, tone: "info" },
                            { label: t("statSpent"), value: formatMoney(stats.spent), icon: WalletIcon, tone: "success", hint: t("statSpentHint") },
                            { label: t("statFirst"), value: stats.first_order_on ? date(stats.first_order_on) : t("none"), icon: CalendarPlusIcon, tone: "neutral" },
                            { label: t("statLast"), value: stats.last_order_on ? date(stats.last_order_on) : t("none"), icon: CalendarCheckIcon, tone: "neutral" },
                        ]}
                    />
                )}
            </PageHeader>

            {customer.alert && (
                <Alert variant="warning">
                    <TriangleAlertIcon />
                    <AlertTitle>{t("alert")}</AlertTitle>
                    <AlertDescription>{customer.alert}</AlertDescription>
                </Alert>
            )}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
                <div className="flex min-w-0 flex-col gap-6">
                    {can("orders.view") && <CustomerOrders customer={customer} />}
                    <Addresses addresses={addresses} />
                </div>
                <div className="flex flex-col gap-6">
                    <CustomerFields customer={customer} />
                    <CustomerHistory customer={customer} />
                </div>
            </div>

            <ConfirmDelete
                open={deleting}
                onOpenChange={setDeleting}
                title={t("deleteTitle", { name: customer.name })}
                description={t("deleteText")}
                pending={remove.isPending}
                onConfirm={() => remove.mutate()}
            />
        </div>
    );
}

/** Contacts, the language messages go in, the warning for whoever takes the order and a note; saved together. */
function CustomerFields({ customer }: { customer: Customer | null }) {
    const t = useTranslations("customers");
    const tc = useTranslations("common");
    const can = useCan();
    const router = useRouter();
    const queryClient = useQueryClient();
    const editable = can("customers.manage");
    const [form, setForm] = useState({
        name: customer?.name ?? "",
        phone: customer?.phone ?? "",
        email: customer?.email ?? "",
        locale: customer?.locale ?? "none",
        alert: customer?.alert ?? "",
        note: customer?.note ?? "",
    });
    const [errors, setErrors] = useState<FieldErrors>({});
    const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
    const save = useMutation({
        mutationFn: () =>
            api<CustomerCard>(customer ? `/customers/${customer.id}` : "/customers", {
                method: customer ? "PATCH" : "POST",
                body: JSON.stringify({
                    name: form.name.trim(),
                    phone: form.phone,
                    email: orNull(form.email),
                    locale: form.locale === "none" ? null : form.locale,
                    alert: orNull(form.alert),
                    note: orNull(form.note),
                }),
            }),
        onSuccess: (card) => {
            setErrors({});
            toast.success(customer ? t("saved") : t("created"));
            queryClient.invalidateQueries({ queryKey: CUSTOMERS_KEY });
            if (!customer) router.replace(`/customers/${card.data.id}`);
        },
        onError: (error) => {
            if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors);
            else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
        },
    });

    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    <UserRoundIcon className="size-4" /> {t("contacts")}
                </CardTitle>
                <CardDescription>{t("contactsText")}</CardDescription>
            </CardHeader>
            <CardContent>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        save.mutate();
                    }}
                >
                    <fieldset disabled={!editable} className="flex flex-col gap-4">
                        <TextField label={t("name")} name="name" value={form.name} onChange={(name) => set({ name })} errors={errors} required maxLength={100} />
                        <PhoneField label={t("phone")} name="phone" value={form.phone} onChange={(phone) => set({ phone })} errors={errors} required />
                        <TextField label={t("email")} name="email" type="email" value={form.email} onChange={(email) => set({ email })} errors={errors} maxLength={255} />
                        <SelectField
                            label={t("locale")}
                            name="locale"
                            value={form.locale}
                            onChange={(locale) => set({ locale: locale as typeof form.locale })}
                            options={[
                                { value: "none", label: t("localeNone") },
                                { value: "az", label: t("locales.az") },
                                { value: "ru", label: t("locales.ru") },
                            ]}
                            errors={errors}
                            hint={t("localeHint")}
                        />
                        <TextField
                            label={t("alert")}
                            name="alert"
                            value={form.alert}
                            onChange={(alert) => set({ alert })}
                            errors={errors}
                            maxLength={255}
                            placeholder={t("alertPlaceholder")}
                            hint={t("alertHint")}
                        />
                        <Field>
                            <FieldLabel htmlFor="note">{t("note")}</FieldLabel>
                            <Textarea id="note" value={form.note} onChange={(e) => set({ note: e.target.value })} rows={4} maxLength={5000} placeholder={t("notePlaceholder")} />
                            <FieldDescription>{t("noteHint")}</FieldDescription>
                        </Field>
                        {editable && (
                            <Button type="submit" className="self-end" disabled={save.isPending}>
                                {save.isPending ? tc("saving") : t("save")}
                            </Button>
                        )}
                    </fieldset>
                </form>
            </CardContent>
        </Card>
    );
}

/** The customer's orders, newest delivery first, page by page. */
function CustomerOrders({ customer }: { customer: Customer }) {
    const t = useTranslations("customers");
    const to = useTranslations("orders");
    const locale = useLocale() as ContentLocale;
    const router = useRouter();
    const [page, setPage] = useState(1);
    const { data, isLoading } = useQuery({
        queryKey: [...ORDERS_KEY, "customer", customer.id, page],
        queryFn: () => api<Paginated<Order>>(`/orders?filter[customer_id]=${customer.id}&sort=-delivery_date&page=${page}&per_page=10`),
        placeholderData: keepPreviousData,
    });
    const columns = 6;

    return (
        <div className="flex flex-col gap-3">
            <h2 className="type-section-title flex items-center gap-2">
                <ClipboardListIcon className="size-4" /> {t("ordersTitle")}
            </h2>
            <ListFrame>
                <ListTable>
                    <TableHeader>
                        <tr>
                            <TableHead className="w-20">№</TableHead>
                            <TableHead className="w-32">{to("when")}</TableHead>
                            <TableHead>{to("what")}</TableHead>
                            <TableHead className="w-28 text-right">{to("total")}</TableHead>
                            <TableHead className="w-32">{to("status")}</TableHead>
                            <TableHead className="w-12" />
                        </tr>
                    </TableHeader>
                    <TableBody>
                        {isLoading && <SkeletonRows columns={columns} rows={3} />}
                        {data?.data.map((order) => (
                            <ClickableRow key={order.id} onOpen={() => router.push(`/orders/${order.id}`)} href={`/orders/${order.id}`}>
                                <TableCell className="font-semibold tabular-nums">#{order.number}</TableCell>
                                <TableCell>
                                    <span className="flex flex-col">
                                        <span className="tabular-nums">{date(order.delivery_date)}</span>
                                        <SlotLabel order={order} className="type-meta" />
                                    </span>
                                </TableCell>
                                <TableCell className="max-w-72 text-sm whitespace-normal">
                                    <span className="line-clamp-2">{order.items.map((line) => lineText(line, locale)).join(", ")}</span>
                                </TableCell>
                                <TableCell className="text-right">
                                    <span className="flex flex-col items-end gap-1">
                                        <span className="font-medium tabular-nums">{formatMoney(order.total)}</span>
                                        <PaymentBadge status={order.payment_status} />
                                    </span>
                                </TableCell>
                                <TableCell>
                                    <StatusBadge status={order.status} />
                                </TableCell>
                                <TableCell className="text-right">{order.status !== "cancelled" && <InvoiceButton orderId={order.id} iconOnly />}</TableCell>
                            </ClickableRow>
                        ))}
                        {data && data.data.length === 0 && <EmptyRow columns={columns} icon={ClipboardListIcon} title={t("noOrders")} description={t("noOrdersText")} />}
                    </TableBody>
                </ListTable>
                {data && data.meta.total > 0 && <ListPagination meta={data.meta} onPage={setPage} noun={to("noun")} />}
            </ListFrame>
        </div>
    );
}

/** Where flowers were taken, most used first. */
function Addresses({ addresses }: { addresses: Address[] }) {
    const t = useTranslations("customers");
    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    <MapPinIcon className="size-4" /> {t("addresses")}
                </CardTitle>
                <CardDescription>{t("addressesText")}</CardDescription>
            </CardHeader>
            <CardContent>
                {addresses.length === 0 ? (
                    <p className="type-meta">{t("noAddresses")}</p>
                ) : (
                    <ul className="flex flex-col divide-y">
                        {addresses.map((row) => (
                            <li key={row.address} className="flex flex-col py-2">
                                <span className="text-sm">{row.address}</span>
                                <span className="type-meta">{t("addressTimes", { count: row.times, date: date(row.last_on) })}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}

/** What was changed in the card and by whom ("Телефон: … → …"). */
function CustomerHistory({ customer }: { customer: Customer }) {
    const t = useTranslations("customers");
    const [page, setPage] = useState(1);
    const { data } = useQuery({
        queryKey: [...CUSTOMERS_KEY, customer.id, "history", page, customer],
        queryFn: () => api<Paginated<Activity>>(`/customers/${customer.id}/history?page=${page}&per_page=10`),
        placeholderData: keepPreviousData,
    });
    const show = (field: string, value: unknown) => {
        if (value === null || value === undefined || value === "") return "—";
        if (field === "phone") return formatPhone(String(value));
        if (field === "locale") return t(`locales.${value as "az"}`);
        return String(value);
    };

    return (
        <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
                <CardTitle className="type-section-title flex items-center gap-2">
                    <HistoryIcon className="size-4" /> {t("history")}
                </CardTitle>
            </CardHeader>
            <CardContent className="pb-2">
                {data?.data.length === 0 && <p className="type-meta pb-4">{t("noHistory")}</p>}
                <ol className="flex flex-col">
                    {data?.data.map((entry) => {
                        const after = entry.changes?.attributes ?? {};
                        const before = entry.changes?.old ?? {};
                        const fields = Object.keys(after).filter((f) => f in { name: 1, phone: 1, email: 1, locale: 1, note: 1, alert: 1 });
                        return (
                            <li key={entry.id} className="flex flex-col gap-0.5 border-b py-3 last:border-0">
                                <span className="text-sm">{entry.event === "created" ? t("historyCreated") : t("historyChanged")}</span>
                                {entry.event !== "created" &&
                                    fields.map((field) => (
                                        <span key={field} className="type-meta break-words">
                                            {field === "note" ? t("fields.note") : `${t(`fields.${field as "name"}`)}: ${show(field, before[field])} → ${show(field, after[field])}`}
                                        </span>
                                    ))}
                                <span className="type-meta">
                                    {dateTime(entry.created_at)} · {entry.causer?.name ?? t("historySystem")}
                                </span>
                            </li>
                        );
                    })}
                </ol>
            </CardContent>
            {data && data.meta.total > 10 && <ListPagination meta={data.meta} onPage={setPage} noun={t("history")} />}
        </Card>
    );
}
