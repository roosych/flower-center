"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BanknoteIcon, CreditCardIcon, InfoIcon, PencilIcon, PlusIcon, Trash2Icon, WalletIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ListEmpty, ListFrame, RowActions } from "@/components/data-list";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { type FieldErrors, SelectField, TextField, ToggleList, ToggleRow } from "@/components/form-fields";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { TranslatableField } from "@/components/translatable-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { GatewayField, PaymentGateway, PaymentMethod } from "@/lib/api/types";
import { type ContentLocale, type Translated, pick } from "@/lib/translations";

const KEY = ["payment-methods"] as const;

export function PaymentMethodsScreen() {
    return (
        <RequirePermission permission="payments.view">
            <PaymentMethods />
        </RequirePermission>
    );
}

/** The ways customers pay, in the order the checkout shows them; each taken by a gateway (cash, a bank). */
function PaymentMethods() {
    const t = useTranslations("paymentMethods");
    const tc = useTranslations("common");
    const can = useCan();
    const queryClient = useQueryClient();
    const locale = useLocale() as ContentLocale;
    const [editing, setEditing] = useState<PaymentMethod | "new" | null>(null);
    const [deleting, setDeleting] = useState<PaymentMethod | null>(null);
    const { data } = useQuery({ queryKey: KEY, queryFn: async () => (await api<{ data: PaymentMethod[] }>("/payment-methods")).data });
    const gateways = useQuery({
        queryKey: [...KEY, "gateways"],
        queryFn: async () => (await api<{ data: PaymentGateway[] }>("/payment-methods/gateways")).data,
        staleTime: Infinity,
    });
    const editable = can("payments.manage");

    const reorder = useMutation({
        mutationFn: (ids: number[]) => api("/payment-methods/reorder", { method: "POST", body: JSON.stringify({ ids }) }),
        onError: (error) => {
            toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
            queryClient.invalidateQueries({ queryKey: KEY });
        },
    });

    if (!data || !gateways.data) return <PageSkeleton />;
    const add = editable && (
        <Button onClick={() => setEditing("new")}>
            <PlusIcon /> {t("add")}
        </Button>
    );

    return (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
            <PageHeader title={t("title")} description={t("description")} actions={add} />
            <div className="flex flex-col gap-3">
                <ListFrame>
                    {data.length === 0 ? (
                        <ListEmpty icon={WalletIcon} title={t("empty")} description={t("emptyText")} action={add} />
                    ) : (
                        <SortableList
                            ids={data.map((m) => m.id)}
                            sortable={editable}
                            onMove={(order) => {
                                const ids = order.map(Number);
                                queryClient.setQueryData<PaymentMethod[]>(
                                    KEY,
                                    ids.map((id) => data.find((m) => m.id === id)!),
                                );
                                reorder.mutate(ids);
                            }}
                        >
                            {data.map((method) => {
                                const Icon = method.is_online ? CreditCardIcon : BanknoteIcon;
                                return (
                                    <SortableRow key={method.id} id={method.id} sortable={editable}>
                                        {(handle) => (
                                            <div className="flex items-center gap-3 px-3 py-2.5">
                                                {handle}
                                                <button type="button" onClick={() => setEditing(method)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                                                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                                        <Icon className="size-5" />
                                                    </span>
                                                    <span className="flex min-w-0 flex-col">
                                                        <span className="truncate font-medium">{pick(method.name, locale)}</span>
                                                        <span className="type-meta truncate">
                                                            {method.gateway_name}
                                                            {pick(method.description, locale) && ` · ${pick(method.description, locale)}`}
                                                        </span>
                                                    </span>
                                                </button>
                                                {!method.is_active && <Badge variant="neutral">{t("hidden")}</Badge>}
                                                <Badge variant={method.is_online ? "info" : "neutral"}>{method.is_online ? t("online") : t("offline")}</Badge>
                                                <RowActions
                                                    actions={[
                                                        { label: tc("edit"), icon: PencilIcon, onSelect: () => setEditing(method) },
                                                        ...(editable ? [{ label: tc("delete"), icon: Trash2Icon, onSelect: () => setDeleting(method), destructive: true }] : []),
                                                    ]}
                                                />
                                            </div>
                                        )}
                                    </SortableRow>
                                );
                            })}
                        </SortableList>
                    )}
                </ListFrame>
                {editable && data.length > 1 && <p className="type-meta">{t("dragHint")}</p>}
            </div>

            <Alert>
                <InfoIcon />
                <AlertTitle>{t("banksTitle")}</AlertTitle>
                <AlertDescription>{t("banksText")}</AlertDescription>
            </Alert>

            {editing && (
                <MethodDialog key={editing === "new" ? "new" : editing.id} method={editing === "new" ? null : editing} gateways={gateways.data} editable={editable} onClose={() => setEditing(null)} />
            )}
            <DeleteDialog
                target={deleting && `/payment-methods/${deleting.id}`}
                onClose={() => setDeleting(null)}
                title={t("deleteTitle", { name: deleting ? pick(deleting.name, locale) : "" })}
                description={t("deleteText")}
                invalidate={[[...KEY]]}
                success={t("deleted")}
            />
        </div>
    );
}

type Settings = Record<string, string | boolean | null>;

function MethodDialog({ method, gateways, editable, onClose }: { method: PaymentMethod | null; gateways: PaymentGateway[]; editable: boolean; onClose: () => void }) {
    const t = useTranslations("paymentMethods");
    const tc = useTranslations("common");
    const queryClient = useQueryClient();
    const [name, setName] = useState<Translated>(method?.name ?? {});
    const [description, setDescription] = useState<Translated>(method?.description ?? {});
    const [gatewayCode, setGatewayCode] = useState(method?.gateway ?? gateways[0]?.code ?? "cash");
    const [settings, setSettings] = useState<Settings>(method?.settings ?? {});
    const [active, setActive] = useState(method?.is_active ?? true);
    const [errors, setErrors] = useState<FieldErrors>({});
    const gateway = gateways.find((g) => g.code === gatewayCode);
    // Secrets already stored for this very gateway: an empty field keeps them.
    const storedSecrets = method && method.gateway === gatewayCode ? method.secrets_set : [];

    const save = useMutation({
        mutationFn: () =>
            api<{ data: PaymentMethod }>(method ? `/payment-methods/${method.id}` : "/payment-methods", {
                method: method ? "PATCH" : "POST",
                body: JSON.stringify({ name, description, gateway: gatewayCode, is_active: active, settings }),
            }),
        onSuccess: () => {
            toast.success(t("saved"));
            queryClient.invalidateQueries({ queryKey: KEY });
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
            title={method ? t("edit") : t("new")}
            description={t("description")}
            onSubmit={() => {
                setErrors({});
                save.mutate();
            }}
            footer={
                <>
                    <Button type="button" variant="outline" onClick={onClose}>
                        {tc("cancel")}
                    </Button>
                    {editable && (
                        <Button type="submit" disabled={save.isPending}>
                            {save.isPending ? tc("saving") : tc("save")}
                        </Button>
                    )}
                </>
            }
        >
            <fieldset disabled={!editable} className="grid gap-4">
                <TranslatableField label={t("name")} name="name" value={name} onChange={setName} errors={errors} required maxLength={60} placeholder={t("namePlaceholder")} />
                <TranslatableField
                    label={t("caption")}
                    name="description"
                    value={description}
                    onChange={setDescription}
                    errors={errors}
                    maxLength={160}
                    placeholder={t("captionPlaceholder")}
                    hint={t("captionHint")}
                />
                <SelectField
                    label={t("gateway")}
                    name="gateway"
                    value={gatewayCode}
                    onChange={(code) => {
                        setGatewayCode(code);
                        // Another gateway's keys mean nothing here; coming back to the stored one restores its plain settings.
                        setSettings(method && method.gateway === code ? method.settings : {});
                    }}
                    options={gateways.map((g) => ({ value: g.code, label: g.name }))}
                    errors={errors}
                    hint={t("gatewayHint")}
                />
                {gateway && gateway.fields.length > 0 && (
                    <div className="flex flex-col gap-4 rounded-xl border bg-muted/30 p-4">
                        <span className="text-sm font-medium">{t("gatewaySettings", { name: gateway.name })}</span>
                        {gateway.fields.map((field) => (
                            <GatewaySetting
                                key={field.key}
                                field={field}
                                value={settings[field.key] ?? null}
                                stored={storedSecrets.includes(field.key)}
                                onChange={(value) => setSettings((s) => ({ ...s, [field.key]: value }))}
                                errors={errors}
                            />
                        ))}
                    </div>
                )}
                <ToggleList>
                    <ToggleRow id="method_active" label={t("active")} description={t("activeHint")} checked={active} onChange={setActive} />
                </ToggleList>
                {errors.is_active && <p className="text-sm text-destructive">{errors.is_active[0]}</p>}
            </fieldset>
        </FormDialog>
    );
}

/** One of a gateway's settings, drawn by its type. A stored secret shows as "saved", never its value. */
function GatewaySetting({
    field,
    value,
    stored,
    onChange,
    errors,
}: {
    field: GatewayField;
    value: string | boolean | null;
    stored: boolean;
    onChange: (value: string | boolean | null) => void;
    errors: FieldErrors;
}) {
    const t = useTranslations("paymentMethods");
    const name = `settings.${field.key}`;

    if (field.type === "boolean") {
        return (
            <ToggleList>
                <ToggleRow id={name} label={field.label} description={field.hint ?? undefined} checked={value === true} onChange={onChange} />
            </ToggleList>
        );
    }
    if (field.type === "select") {
        return (
            <SelectField
                label={field.label}
                name={name}
                value={typeof value === "string" ? value : ""}
                onChange={onChange}
                options={field.options ?? []}
                errors={errors}
                hint={field.hint ?? undefined}
            />
        );
    }

    const secret = field.type === "secret";
    return (
        <TextField
            label={field.required ? `${field.label} *` : field.label}
            name={name}
            type={secret ? "password" : "text"}
            autoComplete={secret ? "new-password" : "off"}
            value={typeof value === "string" ? value : ""}
            onChange={(next) => onChange(next)}
            errors={errors}
            placeholder={secret && stored ? "••••••••" : undefined}
            hint={secret ? (stored ? t("secretSet") : (field.hint ?? t("secretEmpty"))) : (field.hint ?? undefined)}
            inputClassName="font-mono"
        />
    );
}
