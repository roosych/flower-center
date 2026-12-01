"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageIcon, LandmarkIcon, SearchIcon, StoreIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { type FieldErrors, TextField, orNull } from "@/components/form-fields";
import { ImageUpload } from "@/components/image-upload";
import { PageHeader } from "@/components/page-header";
import { PhoneField } from "@/components/phone-field";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { SeoPreview } from "@/components/seo-preview";
import { SettingsSection } from "@/components/settings-section";
import { TranslatableField } from "@/components/translatable-field";
import { AnnouncementSection, PhotoNoteSection } from "./marketing-sections";
import { AccentSection, FaviconSection, LogoSection } from "./brand-sections";
import { TrackingSections } from "./tracking-sections";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useListParams } from "@/hooks/use-list-params";
import { ApiError, api } from "@/lib/api/client";
import type { Settings } from "@/lib/api/types";
import { CONTENT_LOCALES, type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";

export function SettingsScreen() {
    return (
        <RequirePermission permission="settings.manage">
            <SettingsLoader />
        </RequirePermission>
    );
}

function SettingsLoader() {
    const { data } = useQuery({
        queryKey: ["settings"],
        queryFn: async () => (await api<{ data: Settings }>("/settings")).data,
    });

    return data ? <SettingsForm settings={data} /> : <PageSkeleton />;
}

const TABS = ["shop", "brand", "marketing", "seo", "analytics"] as const;
type Tab = (typeof TABS)[number];
/** Which settings group each tab edits (errors come back as "group.field"). */
const TAB_GROUP: Record<Tab, string> = { shop: "shop", brand: "brand", marketing: "marketing", seo: "seo", analytics: "tracking" };

/**
 * The shop's settings on five tabs: contacts; the logo and the accent colour; the bar on top (the promises became stories); search engines and social
 * networks; counters and site verification (analytics).
 * One save for all: switching tabs keeps what was typed.
 */
function SettingsForm({ settings }: { settings: Settings }) {
    const t = useTranslations("settings");
    const tc = useTranslations("common");
    const queryClient = useQueryClient();
    const [shop, setShop] = useState(settings.shop);
    const [seo, setSeo] = useState(settings.seo);
    const [marketing, setMarketing] = useState(settings.marketing);
    const [brand, setBrand] = useState(settings.brand);
    const [tracking, setTracking] = useState(settings.tracking);
    const [errors, setErrors] = useState<FieldErrors>({});
    const [previewLocale, setPreviewLocale] = useState<ContentLocale>("az");
    const { values, set } = useListParams({ tab: "shop", sort: "" });
    const tab = (TABS as readonly string[]).includes(values.tab) ? (values.tab as Tab) : "shop";
    // A tab whose fields the API refused: marked, and opened after a failed save.
    const tabWithErrors = (key: Tab) => Object.keys(errors).some((field) => field.startsWith(`${TAB_GROUP[key]}.`));
    const setShopField =
        <K extends keyof Settings["shop"]>(key: K) =>
        (value: Settings["shop"][K]) =>
            setShop((c) => ({ ...c, [key]: value }));
    const setSeoField =
        <K extends keyof Settings["seo"]>(key: K) =>
        (value: Settings["seo"][K]) =>
            setSeo((c) => ({ ...c, [key]: value }));

    const save = useMutation({
        mutationFn: () =>
            api<{ data: Settings }>("/settings", {
                method: "PATCH",
                body: JSON.stringify({ shop: { ...shop, email: orNull(shop.email ?? ""), instagram: orNull(shop.instagram ?? "") }, seo, brand, marketing, tracking }),
            }),
        onSuccess: ({ data }) => {
            toast.success(t("saved"));
            queryClient.setQueryData(["settings"], data);
            // What was pasted whole (a snippet, a meta tag) comes back as the id the API took out of it.
            setTracking(data.tracking);
        },
        onError: (error) => {
            if (error instanceof ApiError && Object.keys(error.errors).length) {
                setErrors(error.errors);
                toast.error(t("fixErrors"));
                const first = TABS.find((key) => Object.keys(error.errors).some((field) => field.startsWith(`${TAB_GROUP[key]}.`)));
                if (first && first !== tab) set({ tab: first });
            } else toast.error(tc("somethingWrong"));
        },
    });

    const homeTitle = pick(seo.home_title, previewLocale) || pick(shop.name, previewLocale);
    const template = pick(seo.title_template, previewLocale) || "%s";

    return (
        <form
            className="mx-auto flex w-full max-w-3xl flex-col gap-6"
            onSubmit={(event) => {
                event.preventDefault();
                setErrors({});
                save.mutate();
            }}
        >
            <PageHeader
                title={t("title")}
                description={t("description")}
                actions={
                    <Button type="submit" disabled={save.isPending}>
                        {save.isPending ? tc("saving") : tc("save")}
                    </Button>
                }
            >
                <Tabs value={tab} onValueChange={(next) => set({ tab: String(next) })}>
                    <TabsList>
                        {TABS.map((key) => (
                            <TabsTrigger key={key} value={key}>
                                {t(`tabs.${key}`)}
                                {tabWithErrors(key) && <span aria-hidden className="size-1.5 rounded-full bg-destructive" />}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
            </PageHeader>

            {tab === "shop" && (
                <SettingsSection icon={StoreIcon} title={t("shop")} description={t("shopHint")}>
                    <TranslatableField label={t("name")} name="shop.name" value={shop.name} onChange={setShopField("name")} errors={errors} required maxLength={100} className="sm:col-span-2" />
                    <PhoneField label={t("phone")} name="shop.phone" value={shop.phone ?? ""} onChange={(v) => setShopField("phone")(v || null)} errors={errors} />
                    <PhoneField label="WhatsApp" name="shop.whatsapp" value={shop.whatsapp ?? ""} onChange={(v) => setShopField("whatsapp")(v || null)} errors={errors} />
                    <TextField label={t("email")} name="shop.email" type="email" value={shop.email ?? ""} onChange={setShopField("email")} errors={errors} />
                    <TextField
                        label="Instagram"
                        name="shop.instagram"
                        value={shop.instagram ?? ""}
                        onChange={(v) => setShopField("instagram")(v.replace(/^@/, ""))}
                        errors={errors}
                        prefix="@"
                        placeholder="flowers.baku"
                    />
                    <TranslatableField
                        label={t("address")}
                        name="shop.address"
                        value={shop.address}
                        onChange={setShopField("address")}
                        errors={errors}
                        maxLength={255}
                        hint={t("addressHint")}
                        className="sm:col-span-2"
                    />
                    <TranslatableField
                        label={t("hours")}
                        name="shop.working_hours"
                        value={shop.working_hours}
                        onChange={setShopField("working_hours")}
                        errors={errors}
                        maxLength={255}
                        placeholder={t("hoursPlaceholder")}
                        className="sm:col-span-2"
                    />
                </SettingsSection>
            )}

            {tab === "shop" && (
                <SettingsSection icon={LandmarkIcon} title={t("requisites")} description={t("requisitesHint")}>
                    <TextField
                        label={t("legalName")}
                        name="shop.legal_name"
                        value={shop.legal_name ?? ""}
                        onChange={(v) => setShopField("legal_name")(v || null)}
                        errors={errors}
                        maxLength={150}
                        placeholder={t("legalNamePlaceholder")}
                    />
                    <TextField
                        label={t("voen")}
                        name="shop.voen"
                        value={shop.voen ?? ""}
                        onChange={(v) => setShopField("voen")(v.replace(/\D/g, "").slice(0, 10) || null)}
                        errors={errors}
                        inputMode="numeric"
                        inputClassName="tabular-nums"
                    />
                    <Field className="sm:col-span-2">
                        <FieldLabel htmlFor="shop-bank">{t("bank")}</FieldLabel>
                        <Textarea
                            id="shop-bank"
                            value={shop.bank ?? ""}
                            onChange={(e) => setShopField("bank")(e.target.value || null)}
                            rows={3}
                            maxLength={500}
                            placeholder={t("bankPlaceholder")}
                        />
                    </Field>
                </SettingsSection>
            )}

            {tab === "brand" && (
                <>
                    <LogoSection logo={settings.logo} />
                    <FaviconSection favicon={settings.favicon} />
                    <AccentSection value={brand} onChange={(patch) => setBrand((b) => ({ ...b, ...patch }))} errors={errors} />
                </>
            )}

            {tab === "marketing" && (
                <>
                    <AnnouncementSection value={marketing} onChange={(patch) => setMarketing((m) => ({ ...m, ...patch }))} errors={errors} />
                    <PhotoNoteSection value={marketing} onChange={(patch) => setMarketing((m) => ({ ...m, ...patch }))} errors={errors} />
                </>
            )}

            {tab === "analytics" && <TrackingSections value={tracking} onChange={(patch) => setTracking((c) => ({ ...c, ...patch }))} errors={errors} />}

            {tab === "seo" && (
                <>
                    <SettingsSection icon={SearchIcon} title={t("seo")} description={t("seoHint")}>
                        <TranslatableField
                            label={t("titleTemplate")}
                            name="seo.title_template"
                            value={seo.title_template}
                            onChange={setSeoField("title_template")}
                            errors={errors}
                            required
                            maxLength={70}
                            hint={t("titleTemplateHint")}
                            className="sm:col-span-2"
                        />
                        <TranslatableField
                            label={t("homeTitle")}
                            name="seo.home_title"
                            value={seo.home_title}
                            onChange={setSeoField("home_title")}
                            errors={errors}
                            maxLength={70}
                            recommended={60}
                            hint={t("homeTitleHint")}
                            className="sm:col-span-2"
                        />
                        <TranslatableField
                            label={t("homeDescription")}
                            name="seo.home_description"
                            value={seo.home_description}
                            onChange={setSeoField("home_description")}
                            errors={errors}
                            multiline
                            maxLength={200}
                            recommended={160}
                            hint={t("homeDescriptionHint")}
                            className="sm:col-span-2"
                        />
                        <div className="flex flex-col gap-2 sm:col-span-2">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">{t("preview")}</span>
                                <div className="flex rounded-md border p-0.5 text-[11px] font-semibold uppercase">
                                    {CONTENT_LOCALES.map((code) => (
                                        <button
                                            key={code}
                                            type="button"
                                            onClick={() => setPreviewLocale(code)}
                                            className={cn("rounded px-1.5 py-0.5", code === previewLocale ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
                                        >
                                            {code}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <SeoPreview title={homeTitle} url={`${settings.storefront_url}/${previewLocale}`} description={pick(seo.home_description, previewLocale)} />
                            <p className="type-meta">{t("previewHint", { example: template.replace("%s", t("exampleProduct")) })}</p>
                        </div>
                    </SettingsSection>

                    <SettingsSection icon={ImageIcon} title={t("ogImage")} description={t("ogImageHint")} className="sm:grid-cols-1">
                        <ImageUpload<{ data: Settings }>
                            image={settings.og_image}
                            endpoint="/settings/og-image"
                            hint={t("ogImageSize")}
                            onUploaded={({ data }) => queryClient.setQueryData(["settings"], data)}
                            onRemove={async () => {
                                await api("/settings/og-image", { method: "DELETE" });
                                queryClient.setQueryData<Settings>(["settings"], (current) => current && { ...current, og_image: null });
                            }}
                        />
                    </SettingsSection>
                </>
            )}

            <div className="flex justify-end">
                <Button type="submit" disabled={save.isPending}>
                    {save.isPending ? tc("saving") : tc("save")}
                </Button>
            </div>
        </form>
    );
}
