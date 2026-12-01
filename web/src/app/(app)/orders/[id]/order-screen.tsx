"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { BanknoteIcon, CameraIcon, CheckIcon, FlowerIcon, HistoryIcon, ImagePlusIcon, LinkIcon, Loader2Icon, LockIcon, MessageSquareTextIcon, TriangleAlertIcon, TruckIcon, UserIcon, UsersIcon, WalletIcon, XCircleIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { formatPhone } from "@/lib/phone";
import { DateField } from "@/components/date-field";
import { type FieldErrors, SelectField, TextField, ToggleList, ToggleRow } from "@/components/form-fields";
import { MoneyField } from "@/components/money-field";
import { PageHeader } from "@/components/page-header";
import { PhoneField } from "@/components/phone-field";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { SettingsSection } from "@/components/settings-section";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ImageUpload } from "@/components/image-upload";
import { Button } from "@/components/ui/button";
import { useUnit } from "@/components/stock-picker";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useCan } from "@/hooks/use-can";
import { useDebounced } from "@/hooks/use-debounced";
import { ApiError, api, type Paginated } from "@/lib/api/client";
import type { Activity, Order, OrderOptions, OrderPartner, OrderProduct, OrderQuote, OrderSource } from "@/lib/api/types";
import { date as formatDate, dateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { CancelDialog, InvoiceButton, PaymentBadge, StatusBadge, StatusDot } from "../order-bits";
import { BOARD_STATUSES, ORDERS_KEY, ORDER_SOURCES, canMoveTo, cancelBlock, nextStatus, useChangeStatus } from "../use-orders";
import { OrderCustomer } from "./order-customer";
import { OrderMessagesCard } from "./order-messages";
import { type LineDraft, OrderLines, lineKey, linePayload } from "./order-lines";
import { PartnerCreditCard, PartnerPicker } from "./order-partner";

export function OrderScreen({ id }: { id: string }) {
    const creating = id === "new";
    return (
        <RequirePermission permission={creating ? "orders.create" : "orders.view"}>
            <OrderLoader id={creating ? null : Number(id)} />
        </RequirePermission>
    );
}

function OrderLoader({ id }: { id: number | null }) {
    const order = useQuery({
        queryKey: [...ORDERS_KEY, id],
        queryFn: async () => (await api<{ data: Order }>(`/orders/${id}`)).data,
        enabled: id !== null,
    });
    // A constructor's choices for the lines already there.
    const ids = order.data?.items
        .map((line) => line.product_id)
        .filter(Boolean)
        .join(",");
    const products = useQuery({
        queryKey: ["orders", "products", "ids", ids],
        queryFn: async () => (await api<{ data: OrderProduct[] }>(`/orders/products?ids=${ids}`)).data,
        enabled: !!ids,
    });
    // A new wholesale order opened from a partner's card.
    const search = useSearchParams();
    const partnerParam = id === null ? search.get("partner") : null;
    const partner = useQuery({
        queryKey: ["orders", "partners", "ids", partnerParam],
        queryFn: async () => (await api<{ data: OrderPartner[] }>(`/orders/partners?ids=${partnerParam}`)).data[0] ?? null,
        enabled: !!partnerParam,
    });
    if ((id !== null && !order.data) || (ids && !products.data) || (partnerParam && partner.isPending)) return <PageSkeleton />;

    return <OrderForm key={order.data?.id ?? "new"} order={order.data ?? null} known={products.data ?? []} initialPartner={partner.data ?? null} />;
}

const ISO = "yyyy-MM-dd";

/**
 * An order taken by phone or opened from the board: who and for whom, delivery, what, the card, the payment.
 * The money is worked out on the server as the form is filled. An existing order also shows its status,
 * payments and history beside it.
 */
function OrderForm({ order, known, initialPartner }: { order: Order | null; known: OrderProduct[]; initialPartner: OrderPartner | null }) {
    const t = useTranslations("orderForm");
    const to = useTranslations("orders");
    const tc = useTranslations("common");
    const can = useCan();
    const router = useRouter();
    const queryClient = useQueryClient();
    const locale = useLocale() as ContentLocale;
    const params = useSearchParams();
    // What the status lets change (as the server's OrderStatus): the lines and the discount until it is made,
    // who/where/when until it is delivered, then only the notes and the team; a cancelled one nothing.
    const status = order?.status;
    const editable = can(order ? "orders.update" : "orders.create") && status !== "cancelled";
    const linesOpen = !status || status === "new" || status === "confirmed";
    const detailsOpen = !status || (status !== "delivered" && status !== "cancelled");
    const lockNote = status === "cancelled" ? t("lockedCancelled") : status === "delivered" ? t("lockedDelivered") : status === "ready" ? t("lockedLines") : null;

    // A new order from a customer's card comes with their phone and name.
    const [customer, setCustomer] = useState({
        name: order?.customer.name ?? (order ? "" : (params.get("name") ?? "")),
        phone: order?.customer.phone ?? (order ? "" : (params.get("phone") ?? "")),
    });
    // A wholesale order: the partner is the customer. Chosen when the order is placed, then it stays.
    const [wholesale, setWholesale] = useState(!!order?.partner || params.get("kind") === "wholesale" || !!initialPartner);
    const [partner, setPartner] = useState<OrderPartner | null>(
        order?.partner
            ? {
                  id: order.partner.id,
                  name: order.partner.name,
                  status: "active",
                  phone: order.customer.phone,
                  address: null,
                  discount_percent: 0,
                  price_group: null,
              }
            : initialPartner,
    );
    const partnerId = wholesale ? (partner?.id ?? null) : null;
    const [recipient, setRecipient] = useState({
        name: order?.recipient.name ?? "",
        phone: order?.recipient.phone ?? "",
    });
    const [forSomeoneElse, setForSomeoneElse] = useState(!!(order?.recipient.name || order?.recipient.phone));
    const [source, setSource] = useState<OrderSource>(order?.source ?? "phone");
    const [fulfilment, setFulfilment] = useState(order?.fulfilment ?? "delivery");
    const [zoneId, setZoneId] = useState<number | null>(order?.zone?.id ?? null);
    const [date, setDate] = useState(order?.delivery_date ?? params.get("date") ?? format(new Date(), ISO));
    const [slotId, setSlotId] = useState<number | null>(order?.slot?.id ?? null);
    const [address, setAddress] = useState({
        address: order?.address ?? "",
        note: order?.address_note ?? "",
    });
    const [addressFromRecipient, setAddressFromRecipient] = useState(order?.address_from_recipient ?? false);
    const [lines, setLines] = useState<LineDraft[]>(
        () =>
            order?.items
                .filter((l) => l.product_id)
                .map((l) => ({
                    key: lineKey(),
                    product_id: l.product_id!,
                    quantity: l.quantity,
                    ...(l.choice ?? {}),
                })) ?? [],
    );
    const [linesChanged, setLinesChanged] = useState(order === null);
    const [texts, setTexts] = useState({
        card: order?.card_text ?? "",
        comment: order?.comment ?? "",
        note: order?.staff_note ?? "",
    });
    const [notify, setNotify] = useState(order?.notify ?? true);
    const [methodId, setMethodId] = useState<number | null>(order?.payment_method?.id ?? null);
    const [discount, setDiscount] = useState<number | null>(order?.discount || null);
    const [team, setTeam] = useState({
        florist: order?.florist?.id ?? null,
        courier: order?.courier?.id ?? null,
    });
    const [errors, setErrors] = useState<FieldErrors>({});
    const [products, setProducts] = useState(() => new Map(known.map((p) => [p.id, p])));

    const options = useQuery({
        queryKey: ["orders", "options", date, fulfilment === "delivery" ? zoneId : null],
        queryFn: async () => (await api<{ data: OrderOptions }>(`/orders/options?date=${date}${zoneId && fulfilment === "delivery" ? `&zone_id=${zoneId}` : ""}`)).data,
        placeholderData: keepPreviousData,
    });
    const methods = options.data?.payment_methods.filter((m) => m.is_active || m.id === methodId) ?? [];
    // The customer chose how to pay on the site; a paid order's money is in: shown, not changed (the server holds it too).
    const paymentLocked = !!order && (order.source === "site" || order.payment_status === "paid");
    // Who placed it on the site and what they wrote are theirs: read here, not edited (the server holds it too).
    const fromSite = order?.source === "site";
    const method = methodId ?? methods[0]?.id ?? null;

    // The money, worked out by the server as the form changes.
    const quoteBody = useDebounced(
        JSON.stringify({
            partner_id: partnerId,
            fulfilment,
            delivery_zone_id: fulfilment === "delivery" ? zoneId : null,
            delivery_date: date,
            delivery_slot_id: slotId,
            discount: discount ?? 0,
            // An order's agreed lines are kept (and not re-checked) until they are changed.
            ...(linesChanged ? { items: lines.map(linePayload) } : {}),
            order_id: order?.id ?? null,
        }),
        350,
    );
    const quote = useQuery({
        queryKey: ["orders", "quote", quoteBody],
        queryFn: async () =>
            (
                await api<{ data: OrderQuote }>("/orders/quote", {
                    method: "POST",
                    body: quoteBody,
                })
            ).data,
        // Checked on the body that is sent: the debounced one may still hold the previous choice.
        enabled: quoteReady(quoteBody, wholesale),
        placeholderData: keepPreviousData,
        retry: false,
    });
    const quoteErrors: FieldErrors = quote.error instanceof ApiError ? quote.error.errors : {};
    // An existing order keeps its agreed lines until they are changed.
    const priced = linesChanged ? (quote.data?.lines ?? null) : (order?.items ?? null);
    const itemsTotal = linesChanged ? quote.data?.items_total : order?.items_total;
    const deliveryPrice = quote.data?.delivery_price ?? order?.delivery_price;
    const slotPrice = quote.data?.slot_price ?? order?.slot_price ?? 0;
    const appliedDiscount = Math.min(discount ?? 0, itemsTotal ?? 0);
    const total = itemsTotal !== undefined ? itemsTotal + (deliveryPrice ?? 0) + slotPrice - appliedDiscount : null;

    const save = useMutation({
        mutationFn: () =>
            api<{ data: Order }>(order ? `/orders/${order.id}` : "/orders", {
                method: order ? "PATCH" : "POST",
                body: JSON.stringify({
                    ...(wholesale ? { partner_id: partnerId } : { customer }),
                    recipient: forSomeoneElse
                        ? {
                              name: recipient.name || null,
                              phone: recipient.phone || null,
                          }
                        : { name: null, phone: null },
                    ...(order ? {} : { source }),
                    fulfilment,
                    delivery_zone_id: fulfilment === "delivery" ? zoneId : null,
                    delivery_date: date,
                    delivery_slot_id: slotId,
                    address: address.address || null,
                    address_note: address.note || null,
                    address_from_recipient: addressFromRecipient,
                    ...(linesChanged ? { items: lines.map(linePayload) } : {}),
                    card_text: texts.card || null,
                    comment: texts.comment || null,
                    staff_note: texts.note || null,
                    notify,
                    ...(detailsOpen && !paymentLocked ? { payment_method_id: method } : {}),
                    discount: discount ?? 0,
                    florist_id: team.florist,
                    courier_id: team.courier,
                }),
            }),
        onSuccess: ({ data }) => {
            queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
            queryClient.setQueryData([...ORDERS_KEY, data.id], data);
            if (order) toast.success(t("saved"));
            else {
                toast.success(t("created", { number: data.number }));
                router.replace(`/orders/${data.id}`);
            }
        },
        onError: (error) => {
            if (error instanceof ApiError && Object.keys(error.errors).length) {
                setErrors(error.errors);
                toast.error(t("fixErrors"));
            } else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
        },
    });

    const allErrors = { ...quoteErrors, ...errors };
    const zones = options.data?.zones.filter((z) => z.is_active || z.id === zoneId) ?? [];
    const slots = options.data?.day.slots ?? [];
    const staffOptions = [
        { value: "none", label: t("nobody") },
        ...(options.data?.staff ?? []).map((p) => ({
            value: String(p.id),
            label: p.name,
        })),
    ];
    const submit = editable && (
        <Button type="submit" disabled={save.isPending}>
            {save.isPending ? tc("saving") : order ? tc("save") : t("place")}
        </Button>
    );

    return (
        <form
            className="mx-auto flex w-full max-w-6xl flex-col gap-6"
            onSubmit={(event) => {
                event.preventDefault();
                setErrors({});
                save.mutate();
            }}
        >
            <PageHeader
                back={{ href: "/orders", label: to("title") }}
                title={order ? t("title", { number: order.number }) : t("new")}
                meta={
                    order && (
                        <>
                            <StatusBadge status={order.status} />
                            {order.partner && <Badge variant="info">{to("wholesale")}</Badge>}
                            <Badge variant="neutral">{to(`sources.${order.source}`)}</Badge>
                            {order.overdue && <Badge variant="danger">{to("overdue")}</Badge>}
                            {order.late && <Badge variant="danger">{to("late")}</Badge>}
                        </>
                    )
                }
                description={order ? t("placedAt", { when: dateTime(order.created_at) }) : t("newHint")}
                actions={
                    <>
                        {order?.status_url && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() =>
                                    navigator.clipboard.writeText(order.status_url!).then(
                                        () => toast.success(t("linkCopied")),
                                        () => window.prompt(t("copyLink"), order.status_url!),
                                    )
                                }
                            >
                                <LinkIcon />
                                {t("copyLink")}
                            </Button>
                        )}
                        {order && order.items.length > 0 && <InvoiceButton orderId={order.id} />}
                        {submit}
                    </>
                }
            />

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="flex min-w-0 flex-col gap-6">
                    {lockNote && (
                        <Alert variant={status === "cancelled" ? "danger" : "info"}>
                            <LockIcon />
                            <AlertDescription>{lockNote}</AlertDescription>
                        </Alert>
                    )}
                    <fieldset disabled={!editable || !detailsOpen} className="flex min-w-0 flex-col gap-6">
                        <SettingsSection icon={UserIcon} title={t("who")} description={wholesale ? t("whoWholesaleHint") : t("whoHint")}>
                            {!order && (
                                <Field className="sm:col-span-2">
                                    <FieldLabel>{t("kind")}</FieldLabel>
                                    <ToggleGroup
                                        value={[wholesale ? "wholesale" : "retail"]}
                                        onValueChange={(next) => next[0] && setWholesale(next[0] === "wholesale")}
                                        variant="outline"
                                        className="w-fit"
                                    >
                                        <ToggleGroupItem value="retail">{t("retail")}</ToggleGroupItem>
                                        <ToggleGroupItem value="wholesale">{t("wholesale")}</ToggleGroupItem>
                                    </ToggleGroup>
                                </Field>
                            )}
                            {wholesale ? (
                                <PartnerPicker value={partner} onChange={setPartner} errors={allErrors} fixed={!!order} />
                            ) : (
                                <>
                                    {fromSite ? (
                                        <div className="flex flex-col gap-2 text-sm sm:col-span-2">
                                            <InfoRow label={t("customerName")} value={customer.name} />
                                            <InfoRow label={t("customerPhone")} value={formatPhone(customer.phone)} />
                                        </div>
                                    ) : (
                                        <>
                                        <TextField
                                            label={t("customerName")}
                                            name="customer.name"
                                            value={customer.name}
                                            onChange={(name) => setCustomer((c) => ({ ...c, name }))}
                                            errors={allErrors}
                                            required
                                            maxLength={100}
                                        />
                                        <PhoneField
                                            label={t("customerPhone")}
                                            name="customer.phone"
                                            value={customer.phone}
                                            onChange={(phone) =>
                                                setCustomer((c) => ({
                                                    ...c,
                                                    phone,
                                                }))
                                            }
                                            errors={allErrors}
                                            required
                                        />
                                        </>
                                    )}
                                    <OrderCustomer phone={customer.phone} name={customer.name} onName={(name) => setCustomer((c) => ({ ...c, name }))} className="sm:col-span-2" />
                                </>
                            )}
                            {!order && (
                                <SelectField
                                    label={t("source")}
                                    name="source"
                                    value={source}
                                    onChange={(value) => setSource(value as OrderSource)}
                                    options={ORDER_SOURCES.map((s) => ({
                                        value: s,
                                        label: to(`sources.${s}`),
                                    }))}
                                    errors={allErrors}
                                />
                            )}
                            <ToggleList className="sm:col-span-2">
                                <ToggleRow
                                    id="for_someone_else"
                                    icon={UsersIcon}
                                    label={t("forSomeoneElse")}
                                    description={t("forSomeoneElseHint")}
                                    checked={forSomeoneElse}
                                    onChange={setForSomeoneElse}
                                >
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <TextField
                                            label={t("recipientName")}
                                            name="recipient.name"
                                            value={recipient.name}
                                            onChange={(name) =>
                                                setRecipient((r) => ({
                                                    ...r,
                                                    name,
                                                }))
                                            }
                                            errors={allErrors}
                                            maxLength={100}
                                        />
                                        <PhoneField
                                            label={t("recipientPhone")}
                                            name="recipient.phone"
                                            value={recipient.phone}
                                            onChange={(phone) =>
                                                setRecipient((r) => ({
                                                    ...r,
                                                    phone,
                                                }))
                                            }
                                            errors={allErrors}
                                        />
                                    </div>
                                </ToggleRow>
                            </ToggleList>
                        </SettingsSection>
                    </fieldset>

                    <fieldset disabled={!editable} className="contents">
                    <SettingsSection icon={FlowerIcon} title={t("lines")} description={order && !linesChanged ? t("linesKept") : t("linesHint")} className="sm:grid-cols-1">
                        <OrderLines
                            lines={lines}
                            onChange={(next) => {
                                setLines(next);
                                setLinesChanged(true);
                            }}
                            products={products}
                            onKnow={(product) => setProducts((map) => new Map(map).set(product.id, product))}
                            priced={priced}
                            errors={allErrors}
                            disabled={!editable || !linesOpen}
                            partnerId={partnerId}
                        />
                        {allErrors.items && <p className="text-sm text-destructive">{allErrors.items[0]}</p>}
                        {!!quote.data?.shortages.length && <Shortages shortages={quote.data.shortages} />}
                    </SettingsSection>
                    </fieldset>

                    <fieldset disabled={!editable || !detailsOpen} className="flex min-w-0 flex-col gap-6">
                        <SettingsSection icon={TruckIcon} title={t("delivery")} description={t("deliveryHint")}>
                            <Field className="sm:col-span-2">
                                <FieldLabel>{t("fulfilment")}</FieldLabel>
                                <ToggleGroup value={[fulfilment]} onValueChange={(next) => next[0] && setFulfilment(next[0] as "delivery" | "pickup")} variant="outline" className="w-fit">
                                    <ToggleGroupItem value="delivery">{t("byCourier")}</ToggleGroupItem>
                                    <ToggleGroupItem value="pickup">{t("pickup")}</ToggleGroupItem>
                                </ToggleGroup>
                            </Field>
                            {fulfilment === "delivery" && (
                                <SelectField
                                    label={t("zone")}
                                    name="delivery_zone_id"
                                    value={zoneId ? String(zoneId) : ""}
                                    onChange={(value) => setZoneId(Number(value))}
                                    options={zones.map((z) => ({
                                        value: String(z.id),
                                        label: `${pick(z.name, locale)} · ${z.price ? formatMoney(z.price) : t("free")}${z.free_from ? ` (${t("freeFrom", { sum: formatMoney(z.free_from) })})` : ""}`,
                                        visual: (
                                            <span
                                                className="size-2.5 rounded-full"
                                                style={{
                                                    background: z.color ?? "#16a34a",
                                                }}
                                            />
                                        ),
                                    }))}
                                    placeholder={t("chooseZone")}
                                    errors={allErrors}
                                    className="sm:col-span-2"
                                />
                            )}
                            <DateField label={t("date")} name="delivery_date" value={date} onChange={(value) => value && setDate(value)} errors={allErrors} required />
                            <Field data-invalid={allErrors.delivery_slot_id ? true : undefined}>
                                <FieldLabel>{fulfilment === "pickup" ? t("pickupTime") : t("slot")}</FieldLabel>
                                {options.data?.day.closed && (
                                    <p className="text-sm text-destructive">
                                        {t("closedDay", {
                                            reason: pick(options.data.day.reason, locale) || "—",
                                        })}
                                    </p>
                                )}
                                <div className="flex flex-wrap gap-1.5">
                                    {fulfilment === "pickup" && (
                                        <SlotChip on={slotId === null} onClick={() => setSlotId(null)}>
                                            {t("anyTime")}
                                        </SlotChip>
                                    )}
                                    {slots.map((slot) => (
                                        <SlotChip key={slot.id} on={slotId === slot.id} onClick={() => setSlotId(slot.id)} muted={!slot.available}>
                                            <span className="tabular-nums">
                                                {slot.from}–{slot.to}
                                            </span>
                                            {slot.price > 0 && <span className="text-xs text-muted-foreground">+{formatMoney(slot.price)}</span>}
                                            {!slot.available && <span className="text-xs text-muted-foreground">· {t(`slotWhy.${slot.reason ?? "closed"}`)}</span>}
                                            {slot.capacity ? (
                                                <span className="text-xs text-muted-foreground tabular-nums">
                                                    {slot.booked}/{slot.capacity}
                                                </span>
                                            ) : null}
                                        </SlotChip>
                                    ))}
                                    {slots.length === 0 && <span className="type-meta">{t("noSlots")}</span>}
                                </div>
                                {allErrors.delivery_slot_id && <p className="text-sm text-destructive">{allErrors.delivery_slot_id[0]}</p>}
                                {!allErrors.delivery_slot_id && <p className="type-meta">{t("slotHint")}</p>}
                            </Field>
                            {fulfilment === "delivery" && (
                                <>
                                    <TextField
                                        label={t("address")}
                                        name="address"
                                        value={address.address}
                                        onChange={(value) =>
                                            setAddress((a) => ({
                                                ...a,
                                                address: value,
                                            }))
                                        }
                                        errors={allErrors}
                                        placeholder={t("addressPlaceholder")}
                                        maxLength={255}
                                        className="sm:col-span-2"
                                    />
                                    <TextField
                                        label={t("addressNote")}
                                        name="address_note"
                                        value={address.note}
                                        onChange={(value) =>
                                            setAddress((a) => ({
                                                ...a,
                                                note: value,
                                            }))
                                        }
                                        errors={allErrors}
                                        placeholder={t("addressNotePlaceholder")}
                                        maxLength={255}
                                        className="sm:col-span-2"
                                    />
                                    <div className="sm:col-span-2">
                                        <ToggleRow
                                            id="address_from_recipient"
                                            label={t("addressFromRecipient")}
                                            description={t("addressFromRecipientHint")}
                                            checked={addressFromRecipient}
                                            onChange={setAddressFromRecipient}
                                        />
                                    </div>
                                </>
                            )}
                        </SettingsSection>
                    </fieldset>

                    <SettingsSection icon={WalletIcon} title={t("payment")} description={t("paymentHint")}>
                        {paymentLocked ? (
                            <div className="flex flex-col gap-2 text-sm sm:col-span-2">
                                <InfoRow label={t("paymentMethod")} value={order?.payment_method ? pick(order.payment_method.name, locale) : "—"} />
                                <InfoRow label={t("discount")} value={order?.discount ? formatMoney(order.discount) : t("noDiscount")} />
                                <p className="type-meta">{order?.payment_status === "paid" ? t("paymentPaid") : t("paymentFromSite")}</p>
                            </div>
                        ) : (
                            <>
                            <fieldset disabled={!editable || !detailsOpen} className="contents">
                                <SelectField
                                    label={t("paymentMethod")}
                                    name="payment_method_id"
                                    value={method ? String(method) : ""}
                                    onChange={(value) => setMethodId(Number(value))}
                                    options={methods.map((m) => ({
                                        value: String(m.id),
                                        label: pick(m.name, locale),
                                    }))}
                                    errors={allErrors}
                                />
                            </fieldset>
                            <fieldset disabled={!editable || !linesOpen} className="contents">
                                <MoneyField label={t("discount")} name="discount" value={discount} onChange={setDiscount} errors={allErrors} hint={t("discountHint")} />
                            </fieldset>
                            </>
                        )}
                    </SettingsSection>

                    <fieldset disabled={!editable} className="contents">
                    <SettingsSection icon={MessageSquareTextIcon} title={t("texts")} description={t("textsHint")} className="sm:grid-cols-1">
                        {fromSite ? (
                            <div className="flex flex-col gap-1 text-sm">
                                <span className="text-muted-foreground">{t("comment")}</span>
                                <p className={texts.comment ? "whitespace-pre-line" : "text-muted-foreground"}>{texts.comment || t("noComment")}</p>
                            </div>
                        ) : (
                            <TextArea
                                label={t("comment")}
                                name="comment"
                                value={texts.comment}
                                onChange={(comment) => setTexts((x) => ({ ...x, comment }))}
                                errors={allErrors}
                                max={1000}
                                hint={t("commentHint")}
                            />
                        )}
                        <TextArea
                            label={t("staffNote")}
                            name="staff_note"
                            value={texts.note}
                            onChange={(note) => setTexts((x) => ({ ...x, note }))}
                            errors={allErrors}
                            max={2000}
                            hint={t("staffNoteHint")}
                        />
                        <ToggleList>
                            <ToggleRow id="notify" label={t("notify")} description={t(notify ? "notifyHint" : "notifyOffHint")} checked={notify} onChange={setNotify} />
                        </ToggleList>
                    </SettingsSection>
                    </fieldset>
                </div>

                <aside className="flex flex-col gap-4 lg:sticky lg:top-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="type-section-title">{t("summary")}</CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-2 text-sm">
                            <SumRow label={t("itemsTotal")} value={itemsTotal} />
                            {fulfilment === "delivery" && <SumRow label={t("deliveryPrice")} value={deliveryPrice} free={t("free")} />}
                            {slotPrice > 0 && <SumRow label={t("slotPrice")} value={slotPrice} />}
                            {appliedDiscount > 0 && <SumRow label={t("discount")} value={-appliedDiscount} />}
                            <div className="mt-1 flex items-baseline justify-between border-t pt-3">
                                <span className="font-medium">{t("total")}</span>
                                <span className="text-2xl font-semibold tabular-nums">{total !== null ? formatMoney(total) : "—"}</span>
                            </div>
                            {order && <PaymentState order={order} />}
                            {quote.data?.zone?.free_from && itemsTotal !== undefined && itemsTotal < quote.data.zone.free_from && (
                                <p className="type-meta">
                                    {t("toFree", {
                                        sum: formatMoney(quote.data.zone.free_from - itemsTotal),
                                    })}
                                </p>
                            )}
                            {quote.isFetching && <p className="type-meta">{t("counting")}</p>}
                        </CardContent>
                    </Card>

                    {quote.data?.partner && <PartnerCreditCard credit={quote.data.partner} />}
                    {order && <StatusCard order={order} />}
                    {/* Who makes it and who takes it: saved with the order ("Save"). */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="type-section-title flex items-center gap-2">
                                <UsersIcon className="size-4" /> {t("team")}
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <fieldset disabled={!editable} className="flex flex-col gap-4">
                                    <SelectField
                                        label={t("florist")}
                                        name="florist_id"
                                        value={team.florist ? String(team.florist) : "none"}
                                        onChange={(value) =>
                                            setTeam((x) => ({
                                                ...x,
                                                florist: value === "none" ? null : Number(value),
                                            }))
                                        }
                                        options={staffOptions}
                                        errors={allErrors}
                                    />
                                    <SelectField
                                        label={t("courier")}
                                        name="courier_id"
                                        value={team.courier ? String(team.courier) : "none"}
                                        onChange={(value) =>
                                            setTeam((x) => ({
                                                ...x,
                                                courier: value === "none" ? null : Number(value),
                                            }))
                                        }
                                        options={staffOptions}
                                        errors={allErrors}
                                    />
                            </fieldset>
                        </CardContent>
                    </Card>
                    {order && <BouquetPhotoCard order={order} />}
                    {order && <OrderMessagesCard order={order} />}
                    {order && can("activity.view") && <HistoryCard order={order} />}
                </aside>
            </div>

            <div className="flex justify-end">{submit}</div>
        </form>
    );
}

/** Can these (debounced) values be priced: lines (or an order's kept ones), a day, a zone for delivery, a partner for a wholesale order. */
function quoteReady(body: string, wholesale: boolean) {
    const q = JSON.parse(body) as {
        items?: unknown[];
        order_id: number | null;
        delivery_date: string;
        fulfilment: string;
        delivery_zone_id: number | null;
        partner_id: number | null;
    };
    return (q.items ? q.items.length > 0 : !!q.order_id) && !!q.delivery_date && (q.fulfilment === "pickup" || !!q.delivery_zone_id) && (!wholesale || !!q.partner_id);
}

function SlotChip({ on, muted, onClick, children }: { on: boolean; muted?: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <button
            type="button"
            aria-pressed={on}
            onClick={onClick}
            className={cn(
                "inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-sm transition-colors hover:bg-muted",
                muted && "border-dashed text-muted-foreground",
                on && "border-primary bg-primary/10 text-foreground ring-1 ring-primary",
            )}
        >
            {children}
        </button>
    );
}

/** A field of the order shown, not edited. */
function InfoRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">{label}</span>
            <span className="text-right font-medium tabular-nums">{value}</span>
        </div>
    );
}

function SumRow({ label, value, free }: { label: string; value: number | undefined; free?: string }) {
    return (
        <div className="flex items-baseline justify-between">
            <span className="text-muted-foreground">{label}</span>
            <span className="tabular-nums">{value === undefined ? "—" : value === 0 && free ? free : value < 0 ? `−${formatMoney(-value)}` : formatMoney(value)}</span>
        </div>
    );
}

function TextArea({
    label,
    name,
    value,
    onChange,
    errors,
    max,
    hint,
    placeholder,
}: {
    label: string;
    name: string;
    value: string;
    onChange: (value: string) => void;
    errors: FieldErrors;
    max: number;
    hint?: string;
    placeholder?: string;
}) {
    return (
        <Field data-invalid={errors[name] ? true : undefined}>
            <FieldLabel htmlFor={name}>{label}</FieldLabel>
            <Textarea id={name} value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} rows={3} placeholder={placeholder} />
            {errors[name] ? <p className="text-sm text-destructive">{errors[name][0]}</p> : hint && <p className="type-meta">{hint}</p>}
        </Field>
    );
}

/**
 * Where the order is: one click to the next step, the others it may go to from the menu (a delivered one only back
 * to "ready", a cancelled one restored), or cancel — not once delivered or paid for.
 */
function StatusCard({ order }: { order: Order }) {
    const t = useTranslations("orders");
    const can = useCan();
    const change = useChangeStatus();
    const [cancelling, setCancelling] = useState(false);
    const cancelled = order.status === "cancelled";
    const next = cancelled ? null : nextStatus(order.status);
    const targets = BOARD_STATUSES.filter((s) => s !== next && canMoveTo(order.status, s));
    const blocked = cancelBlock(order);
    const movable = can("orders.status");

    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title">{t("status")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
                <ol className="flex flex-col gap-1.5 text-sm">
                    {BOARD_STATUSES.map((status, index) => {
                        const reached = !cancelled && BOARD_STATUSES.indexOf(order.status as (typeof BOARD_STATUSES)[number]) >= index;
                        return (
                            <li key={status} className={cn("flex items-center gap-2", !reached && "text-muted-foreground")}>
                                {reached ? <CheckIcon className="size-3.5 text-primary" /> : <StatusDot status={status} className="mx-[3px] opacity-40" />}
                                {t(`statuses.${status}`)}
                            </li>
                        );
                    })}
                </ol>
                {cancelled && (
                    <p className="rounded-lg bg-destructive/10 p-2 text-sm text-destructive">
                        {t("cancelledBecause")}: {order.cancel_reason}
                    </p>
                )}
                {movable && (
                    <div className="flex flex-wrap gap-2">
                        {next && (
                            <Button type="button" size="sm" disabled={change.isPending} onClick={() => change.mutate({ order, status: next })}>
                                {t(`advance.${next as Exclude<typeof next, "new" | "cancelled">}`)}
                            </Button>
                        )}
                        {order.status === "delivered" ? (
                            <Button type="button" size="sm" variant="outline" disabled={change.isPending} onClick={() => change.mutate({ order, status: "ready" })}>
                                {t("backToReady")}
                            </Button>
                        ) : (
                            targets.length > 0 && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger render={<Button type="button" size="sm" variant={cancelled ? "default" : "outline"} />}>
                                        {cancelled ? t("restoreTo") : t("moveTo")}
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="start">
                                        {targets.map((status) => (
                                            <DropdownMenuItem
                                                key={status}
                                                onClick={() =>
                                                    change.mutate({
                                                        order,
                                                        status,
                                                    })
                                                }
                                            >
                                                <StatusDot status={status} /> {t(`statuses.${status}`)}
                                            </DropdownMenuItem>
                                        ))}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )
                        )}
                        {blocked === null && (
                            <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => setCancelling(true)}>
                                <XCircleIcon /> {t("cancelOrder")}
                            </Button>
                        )}
                    </div>
                )}
                {movable && blocked === "paid" && <p className="type-meta">{t("cancelBlocked.paid")}</p>}
            </CardContent>
            <CancelDialog
                key={String(cancelling)}
                order={cancelling ? order : null}
                pending={change.isPending}
                onClose={() => setCancelling(false)}
                onConfirm={(reason, stock) => {
                    change.mutate({
                        order,
                        status: "cancelled",
                        reason,
                        stock,
                    });
                    setCancelling(false);
                }}
            />
        </Card>
    );
}

/** The order's payments: cash waiting for the courier gets "Money received". */
/**
 * Under "To pay" in the summary: whether the money came, how it is paid, and "Money received" for whoever moves
 * orders (the courier), though they may not edit the order. Several payments (a surcharge) are listed one by one.
 */
function PaymentState({ order }: { order: Order }) {
    const t = useTranslations("orders");
    const tc = useTranslations("common");
    const can = useCan();
    const locale = useLocale() as ContentLocale;
    const queryClient = useQueryClient();
    const receive = useMutation({
        mutationFn: (paymentId: number) => api<{ data: Order }>(`/orders/${order.id}/payments/${paymentId}/receive`, { method: "POST" }),
        onSuccess: ({ data }) => {
            queryClient.setQueryData([...ORDERS_KEY, data.id], data);
            queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
            toast.success(t("received"));
        },
        onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
    });
    const payments = order.payments ?? [];
    const pending = payments.filter((p) => p.status === "pending" && order.status !== "cancelled" && can("orders.status"));
    const received = (p: (typeof payments)[number]) =>
        p.paid_at && (
            <span className="type-meta">
                {dateTime(p.paid_at)}
                {p.received_by && ` · ${p.received_by.name}`}
            </span>
        );

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
                <PaymentBadge status={order.payment_status} />
                {order.payment_method && <span className="text-muted-foreground">{pick(order.payment_method.name, locale)}</span>}
                {payments.length === 1 && received(payments[0])}
            </div>
            {order.due_on && order.payment_status !== "paid" && (
                <span className={cn("font-medium", order.overdue ? "text-destructive" : "text-muted-foreground")}>{t("dueOn", { date: formatDate(order.due_on) })}</span>
            )}
            {payments.length > 1 &&
                payments.map((payment) => (
                    <div key={payment.id} className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", payment.status === "cancelled" && "opacity-60")}>
                        <BanknoteIcon className="size-4 text-muted-foreground" />
                        <span className="font-medium tabular-nums">{formatMoney(payment.amount)}</span>
                        <PaymentBadge status={payment.status} />
                        {received(payment)}
                    </div>
                ))}
            {pending.map((payment) => (
                <Button key={payment.id} type="button" variant="outline" className="w-full" disabled={receive.isPending} onClick={() => receive.mutate(payment.id)}>
                    <CheckIcon /> {t("receive")}
                    {pending.length > 1 && ` · ${formatMoney(payment.amount)}`}
                </Button>
            ))}
        </div>
    );
}

/**
 * The made bouquet's photo: the florist usually replies with it to the order's post in Telegram; here it can be
 * seen, put in by hand, replaced or removed. The customer sees it on the order's page on the site.
 */
function BouquetPhotoCard({ order }: { order: Order }) {
    const t = useTranslations("orders");
    const tc = useTranslations("common");
    const can = useCan();
    const queryClient = useQueryClient();
    const photo = order.bouquet_photo ?? null;
    const editable = (can("orders.status") || can("orders.update")) && order.status !== "cancelled";
    const input = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const saved = (data: Order) => {
        queryClient.setQueryData([...ORDERS_KEY, data.id], data);
        queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
    };
    async function upload(file: File | undefined) {
        if (!file) return;
        setUploading(true);
        const body = new FormData();
        body.append("image", file);
        try {
            const response = await fetch(`/api/v1/admin/orders/${order.id}/bouquet-photo`, { method: "POST", body, headers: { Accept: "application/json" } });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new ApiError(response.status, payload.errors?.image?.[0] ?? payload.message ?? tc("somethingWrong"));
            saved(payload.data);
        } catch (error) {
            toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
        }
        setUploading(false);
        if (input.current) input.current.value = "";
    }
    if (!photo && !editable) return null;

    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    <CameraIcon className="size-4" /> {t("bouquetPhoto")}
                </CardTitle>
            </CardHeader>
            <CardContent>
                {editable && !photo ? (
                    // No photo yet: a button, not a big empty frame — it usually comes from Telegram anyway.
                    <div className="flex flex-col gap-2">
                        <Button type="button" variant="outline" className="w-full" disabled={uploading} onClick={() => input.current?.click()}>
                            {uploading ? <Loader2Icon className="animate-spin" /> : <ImagePlusIcon />} {t("uploadPhoto")}
                        </Button>
                        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => upload(event.target.files?.[0])} />
                        <p className="type-meta">{t("bouquetPhotoHint")}</p>
                    </div>
                ) : editable ? (
                    <ImageUpload<{ data: Order }>
                        image={photo}
                        endpoint={`/orders/${order.id}/bouquet-photo`}
                        aspect="aspect-[4/5]"
                        preview="thumb"
                        hint={t("bouquetPhotoHint")}
                        onUploaded={({ data }) => saved(data)}
                        onRemove={async () => saved((await api<{ data: Order }>(`/orders/${order.id}/bouquet-photo`, { method: "DELETE" })).data)}
                    />
                ) : (
                    photo && (
                        <a href={photo.conversions.large ?? photo.url} target="_blank" rel="noopener">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={photo.conversions.thumb ?? photo.url} alt="" className="w-full rounded-xl object-cover" />
                        </a>
                    )
                )}
            </CardContent>
        </Card>
    );
}

/** What happened to the order and who did it, from the activity log. */
function HistoryCard({ order }: { order: Order }) {
    const t = useTranslations("orders");
    const { data } = useQuery({
        queryKey: [...ORDERS_KEY, order.id, "history", order.status_changed_at, order.payment_status, order.bouquet_photo?.id ?? null],
        queryFn: async () => (await api<Paginated<Activity>>(`/activity?filter[subject_type]=order&filter[subject_id]=${order.id}&sort=-id&per_page=30`)).data,
    });

    return (
        <Card>
            <CardHeader>
                <CardTitle className="type-section-title flex items-center gap-2">
                    <HistoryIcon className="size-4" /> {t("history")}
                </CardTitle>
            </CardHeader>
            <CardContent>
                <ol className="flex flex-col gap-2.5 text-sm">
                    {data?.map((entry) => (
                        <li key={entry.id} className="flex flex-col">
                            <span>{historyLine(entry, t)}</span>
                            <span className="type-meta">
                                {dateTime(entry.created_at)} · {entry.causer?.name ?? t("byCustomer")}
                            </span>
                        </li>
                    ))}
                </ol>
            </CardContent>
        </Card>
    );
}

function historyLine(entry: Activity, t: ReturnType<typeof useTranslations<"orders">>) {
    const after = entry.changes?.attributes ?? {};
    if (entry.description === "payment_received")
        return t("history_received", {
            sum: formatMoney(Number(after.payment_received)),
        });
    if (entry.description === "bouquet_photo") {
        return entry.properties?.telegram ? t("history_bouquet_photo_telegram") : t("history_bouquet_photo");
    }
    if (entry.description === "bouquet_photo_removed") return t("history_bouquet_photo_removed");
    if (entry.event === "created") return t("history_created");
    if (typeof after.status === "string")
        return t("history_status", {
            status: t(`statuses.${after.status as Order["status"]}`),
        });
    const fields = Object.keys(after).filter((f) => f !== "status_changed_at");
    return t("history_changed", { count: fields.length });
}

/** The stock has less than these lines want: a warning, the order is taken anyway. */
function Shortages({ shortages }: { shortages: OrderQuote["shortages"] }) {
    const t = useTranslations("stock");
    const unit = useUnit();
    return (
        <Alert variant="warning">
            <TriangleAlertIcon />
            <AlertTitle>{t("shortageTitle")}</AlertTitle>
            <AlertDescription>
                <p>{t("shortageText")}</p>
                <ul className="list-disc pl-4">
                    {shortages.map((s) => (
                        <li key={s.stock_item_id}>
                            {t("shortageLine", {
                                name: s.name,
                                need: unit(s.need, s.unit),
                                available: unit(s.available, s.unit),
                            })}
                        </li>
                    ))}
                </ul>
            </AlertDescription>
        </Alert>
    );
}
