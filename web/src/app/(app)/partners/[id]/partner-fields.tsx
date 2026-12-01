"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2Icon, PercentIcon, UserRoundIcon, WalletIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { type FieldErrors, SelectField, TextField, ToggleList, ToggleRow, orNull } from "@/components/form-fields";
import { MoneyField } from "@/components/money-field";
import { PhoneField } from "@/components/phone-field";
import { SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { Partner, PartnerType } from "@/lib/api/types";
import { relative } from "@/lib/format";
import { PARTNERS_KEY, PARTNER_TYPES } from "../use-partners";
import type { PartnerOptions } from "./partner-screen";

/** The partner's settings: the company, the wholesale terms, the owner who signs in by phone. Saved together. */
export function PartnerFields({ partner, options }: { partner: Partner | null; options: PartnerOptions }) {
    const managers = options.managers;
    const t = useTranslations("partners");
    const tc = useTranslations("common");
    const can = useCan();
    const router = useRouter();
    const queryClient = useQueryClient();
    const editable = can("partners.manage");
    const [company, setCompany] = useState({
        name: partner?.name ?? "",
        voen: partner?.voen ?? "",
        type: partner?.type ?? ("shop" as PartnerType),
        address: partner?.address ?? "",
        note: partner?.note ?? "",
        manager_id: partner?.manager?.id ?? null,
    });
    const [terms, setTerms] = useState({
        price_group_id: partner ? (partner.price_group?.id ?? null) : (options.price_groups.find((g) => g.is_default)?.id ?? null),
        credit: partner ? partner.credit_limit !== null : false,
        credit_limit: partner?.credit_limit ?? null,
        payment_days: partner?.payment_days ? String(partner.payment_days) : "",
    });
    const [owner, setOwner] = useState({ name: partner?.owner?.name ?? "", phone: partner?.owner?.phone ?? "", locale: partner?.owner?.locale ?? "az" });
    const [errors, setErrors] = useState<FieldErrors>({});

    const save = useMutation({
        mutationFn: () =>
            api<{ data: Partner }>(partner ? `/partners/${partner.id}` : "/partners", {
                method: partner ? "PATCH" : "POST",
                body: JSON.stringify({
                    ...company,
                    voen: orNull(company.voen),
                    address: orNull(company.address),
                    note: orNull(company.note),
                    price_group_id: terms.price_group_id,
                    credit_limit: terms.credit ? (terms.credit_limit ?? 0) : null,
                    payment_days: terms.credit ? Number(terms.payment_days || 0) : 0,
                    owner,
                }),
            }),
        onSuccess: ({ data }) => {
            toast.success(partner ? t("saved") : t("created"));
            queryClient.invalidateQueries({ queryKey: PARTNERS_KEY });
            if (!partner) router.replace(`/partners/${data.id}`);
        },
        onError: (error) => {
            if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors);
            else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
        },
    });

    return (
        <form
            id="partner-form"
            className="mx-auto w-full max-w-3xl min-w-0"
            onSubmit={(e) => {
                e.preventDefault();
                setErrors({});
                save.mutate();
            }}
        >
            <fieldset disabled={!editable} className="flex min-w-0 flex-col gap-6">
                <SettingsSection icon={Building2Icon} title={t("company")} description={t("companyText")}>
                    <TextField
                        label={t("name")}
                        name="name"
                        value={company.name}
                        onChange={(name) => setCompany((c) => ({ ...c, name }))}
                        errors={errors}
                        required
                        maxLength={150}
                        placeholder={t("namePlaceholder")}
                    />
                    <SelectField
                        label={t("type")}
                        name="type"
                        value={company.type}
                        onChange={(type) => setCompany((c) => ({ ...c, type: type as PartnerType }))}
                        options={PARTNER_TYPES.map((k) => ({ value: k, label: t(`types.${k}`) }))}
                        errors={errors}
                    />
                    <TextField
                        label={t("voen")}
                        name="voen"
                        value={company.voen}
                        onChange={(voen) => setCompany((c) => ({ ...c, voen: voen.replace(/\D/g, "").slice(0, 10) }))}
                        errors={errors}
                        inputMode="numeric"
                        hint={t("voenHint")}
                        inputClassName="tabular-nums"
                    />
                    <SelectField
                        label={t("manager")}
                        name="manager_id"
                        value={company.manager_id ? String(company.manager_id) : "none"}
                        onChange={(value) => setCompany((c) => ({ ...c, manager_id: value === "none" ? null : Number(value) }))}
                        options={[{ value: "none", label: t("noManager") }, ...managers.map((m) => ({ value: String(m.id), label: m.name }))]}
                        errors={errors}
                        hint={t("managerHint")}
                    />
                    <TextField
                        label={t("address")}
                        name="address"
                        value={company.address}
                        onChange={(address) => setCompany((c) => ({ ...c, address }))}
                        errors={errors}
                        maxLength={255}
                        placeholder={t("addressPlaceholder")}
                        className="sm:col-span-2"
                    />
                    <Field className="sm:col-span-2">
                        <FieldLabel htmlFor="note">{t("note")}</FieldLabel>
                        <Textarea id="note" value={company.note} onChange={(e) => setCompany((c) => ({ ...c, note: e.target.value }))} rows={3} maxLength={5000} placeholder={t("notePlaceholder")} />
                    </Field>
                </SettingsSection>

                <SettingsSection icon={PercentIcon} title={t("termsTitle")} description={t("termsText")}>
                    <SelectField
                        label={t("priceGroup")}
                        name="price_group_id"
                        value={terms.price_group_id ? String(terms.price_group_id) : "none"}
                        onChange={(value) => setTerms((x) => ({ ...x, price_group_id: value === "none" ? null : Number(value) }))}
                        options={[{ value: "none", label: t("noGroup") }, ...options.price_groups.map((g) => ({ value: String(g.id), label: `${g.name} · −${g.discount_percent}%` }))]}
                        errors={errors}
                        hint={t("priceGroupHint")}
                        className="sm:col-span-2 sm:max-w-sm"
                    />
                    <ToggleList className="sm:col-span-2">
                        <ToggleRow id="credit" icon={WalletIcon} label={t("credit")} description={t("creditHint")} checked={terms.credit} onChange={(credit) => setTerms((x) => ({ ...x, credit }))}>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <MoneyField
                                    label={t("creditLimit")}
                                    name="credit_limit"
                                    value={terms.credit_limit}
                                    onChange={(credit_limit) => setTerms((x) => ({ ...x, credit_limit }))}
                                    errors={errors}
                                    hint={t("creditLimitHint")}
                                />
                                <TextField
                                    label={t("paymentDays")}
                                    name="payment_days"
                                    value={terms.payment_days}
                                    onChange={(value) => setTerms((x) => ({ ...x, payment_days: value.replace(/\D/g, "").slice(0, 3) }))}
                                    errors={errors}
                                    inputMode="numeric"
                                    suffix={t("days")}
                                    placeholder="0"
                                    hint={t("paymentDaysHint")}
                                />
                            </div>
                        </ToggleRow>
                    </ToggleList>
                </SettingsSection>

                <SettingsSection icon={UserRoundIcon} title={t("ownerTitle")} description={t("ownerText")}>
                    <TextField label={t("ownerName")} name="owner.name" value={owner.name} onChange={(name) => setOwner((o) => ({ ...o, name }))} errors={errors} required maxLength={100} />
                    <PhoneField
                        label={t("ownerPhone")}
                        name="owner.phone"
                        value={owner.phone}
                        onChange={(phone) => setOwner((o) => ({ ...o, phone }))}
                        errors={errors}
                        required
                        hint={partner?.owner && (partner.owner.last_login_at ? t("lastLogin", { when: relative(partner.owner.last_login_at) }) : t("neverLoggedIn"))}
                    />
                    <SelectField
                        label={t("ownerLocale")}
                        name="owner.locale"
                        value={owner.locale}
                        onChange={(locale) => setOwner((o) => ({ ...o, locale: locale as "az" | "ru" }))}
                        options={(["az", "ru"] as const).map((l) => ({ value: l, label: t(`locales.${l}`) }))}
                        errors={errors}
                    />
                </SettingsSection>
            </fieldset>
            {editable && (
                <div className="mt-6 flex justify-end">
                    <Button type="submit" disabled={save.isPending}>
                        {save.isPending ? tc("saving") : partner ? tc("save") : t("create")}
                    </Button>
                </div>
            )}
        </form>
    );
}
