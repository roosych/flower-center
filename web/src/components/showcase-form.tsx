"use client";

import { EyeIcon, EyeOffIcon, FileTextIcon, HouseIcon, ImageIcon, LayoutGridIcon, LinkIcon, RotateCcwIcon, SearchIcon, SearchSlashIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { type FieldErrors, TextField, ToggleList, ToggleRow, orNull } from "@/components/form-fields";
import { IconPicker } from "@/components/icon-picker";
import { ImageUpload } from "@/components/image-upload";
import { SeoPreview } from "@/components/seo-preview";
import { SettingsSection } from "@/components/settings-section";
import { TranslatableField } from "@/components/translatable-field";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useListParams } from "@/hooks/use-list-params";
import { api } from "@/lib/api/client";
import type { Showcase } from "@/lib/api/types";
import { CategoryIcon } from "@/lib/category-icons";
import { CONTENT_LOCALES, type ContentLocale, type Translated, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";

/*
 * The parts of every storefront collection page form (category, occasion, recipient): main texts and switches,
 * how it looks (photo, icon, banner), its address and what search engines see. Each screen adds its own fields.
 */

export type ShowcaseDraft = {
  name: Translated;
  slug: Translated;
  description: Translated | null;
  seo_text: Translated | null;
  icon: string | null;
  is_active: boolean;
  show_on_home: boolean;
  seo: { title: Translated | null; description: Translated | null; noindex: boolean; canonical_url: string };
};

export type ShowcaseChange = (patch: Partial<ShowcaseDraft>) => void;

/**
 * The form on three tabs (2026-12-01: on one page it ran to 3300px): main texts and switches; the photo, icon and
 * banner; the address and search engines. The tab is in the address (`?tab=`), "Save" saves all of them.
 */
export const SHOWCASE_TABS = ["main", "look", "seo"] as const;
export type ShowcaseTab = (typeof SHOWCASE_TABS)[number];

/** Which tab holds a field the API refused: the address and SEO fields, the icon; the rest (and a screen's own) on main. */
function showcaseTabOf(field: string): ShowcaseTab {
  if (/^(slug|seo|seo_text)(\.|$)/.test(field)) return "seo";
  if (/^(icon|image|banner)(\.|$)/.test(field)) return "look";
  return "main";
}

/** The open tab and how to switch it; after a refused save, `showErrors` opens the first tab with an error. */
export function useShowcaseTab(errors: FieldErrors) {
  const { values, set } = useListParams({ tab: "main", sort: "" });
  const tab = (SHOWCASE_TABS as readonly string[]).includes(values.tab) ? (values.tab as ShowcaseTab) : "main";
  const withErrors = (key: ShowcaseTab) => Object.keys(errors).some((field) => showcaseTabOf(field) === key);

  return {
    tab,
    open: (next: ShowcaseTab) => set({ tab: next }),
    withErrors,
    showErrors: (refused: FieldErrors) => {
      const first = SHOWCASE_TABS.find((key) => Object.keys(refused).some((field) => showcaseTabOf(field) === key));
      if (first && first !== tab) set({ tab: first });
    },
  };
}

export function ShowcaseTabs({ tabs }: { tabs: ReturnType<typeof useShowcaseTab> }) {
  const t = useTranslations("showcase.tabs");

  return (
    <Tabs value={tabs.tab} onValueChange={(next) => tabs.open(next as ShowcaseTab)}>
      <TabsList>
        {SHOWCASE_TABS.map((key) => (
          <TabsTrigger key={key} value={key}>
            {t(key)}
            {tabs.withErrors(key) && <span aria-hidden className="size-1.5 rounded-full bg-destructive" />}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

export function showcaseDraft(page: Showcase | null): ShowcaseDraft {
  return {
    name: page?.name ?? {},
    slug: page?.slug ?? {},
    description: page?.description ?? null,
    seo_text: page?.seo_text ?? null,
    icon: page?.icon ?? null,
    is_active: page?.is_active ?? true,
    show_on_home: page?.show_on_home ?? false,
    seo: {
      title: page?.seo.title ?? null,
      description: page?.seo.description ?? null,
      noindex: page?.seo.noindex ?? false,
      canonical_url: page?.seo.canonical_url ?? "",
    },
  };
}

/** The draft as the API takes it. */
export const showcasePayload = (draft: ShowcaseDraft) => ({ ...draft, seo: { ...draft.seo, canonical_url: orNull(draft.seo.canonical_url) } });

/** Name, short description and the switches; `children` go between the name and the description (e.g. the parent). */
export function ShowcaseMainSection({
  draft,
  onChange,
  errors,
  description,
  activeHint,
  homeToggle = true,
  children,
}: {
  draft: ShowcaseDraft;
  onChange: ShowcaseChange;
  errors: FieldErrors;
  description: string;
  activeHint?: string;
  homeToggle?: boolean;
  children?: React.ReactNode;
}) {
  const t = useTranslations("showcase");
  const tm = useTranslations("showcaseMain");

  return (
    <SettingsSection icon={LayoutGridIcon} title={tm("title")} description={description}>
      <TranslatableField label={t("name")} name="name" value={draft.name} onChange={(name) => onChange({ name })} errors={errors} required maxLength={100} className="sm:col-span-2" />
      {children}
      <TranslatableField
        label={t("descriptionField")}
        name="description"
        value={draft.description}
        onChange={(value) => onChange({ description: value })}
        errors={errors}
        multiline
        maxLength={500}
        hint={t("descriptionHint")}
        className="sm:col-span-2"
      />
      <ToggleList className="sm:col-span-2">
        <ToggleRow
          id="is_active"
          icon={draft.is_active ? EyeIcon : EyeOffIcon}
          label={t("active")}
          description={activeHint ?? t("activeHint")}
          checked={draft.is_active}
          onChange={(is_active) => onChange({ is_active })}
        />
        {homeToggle && (
          <ToggleRow id="show_on_home" icon={HouseIcon} label={t("showOnHome")} description={t("showOnHomeHint")} checked={draft.show_on_home} onChange={(show_on_home) => onChange({ show_on_home })} />
        )}
      </ToggleList>
    </SettingsSection>
  );
}

/**
 * Photo for tiles, line icon, wide banner and a preview of the tile and the menu chip. Pictures upload at once
 * to `${endpoint}/media/{image|banner}`, so they appear once the page exists.
 */
export function ShowcaseLookSection<T extends Showcase>({
  page,
  endpoint,
  draft,
  onChange,
  editable,
  onMedia,
}: {
  page: T | null;
  endpoint: string | null;
  draft: ShowcaseDraft;
  onChange: ShowcaseChange;
  editable: boolean;
  /** The page as the API answers after an upload, or with a picture removed. */
  onMedia: (page: T) => void;
}) {
  const t = useTranslations("showcase");
  const locale = useLocale() as ContentLocale;
  const icon = <IconPicker label={t("icon")} value={draft.icon} onChange={(value) => onChange({ icon: value })} hint={t("iconHint")} />;
  const remove = (collection: "image" | "banner") => async () => {
    await api(`${endpoint}/media/${collection}`, { method: "DELETE" });
    if (page) onMedia({ ...page, [collection]: null });
  };

  return (
    <SettingsSection icon={ImageIcon} title={t("look")} description={t("lookHint")}>
      {page && endpoint ? (
        <>
          <Field className="gap-2">
            <FieldLabel>{t("image")}</FieldLabel>
            <ImageUpload<{ data: T }>
              image={page.image}
              endpoint={`${endpoint}/media/image`}
              aspect="aspect-square"
              className="max-w-72"
              preview="card"
              hint={t("imageHint")}
              onUploaded={({ data }) => onMedia(data)}
              onRemove={editable ? remove("image") : undefined}
            />
          </Field>
          <div className="flex flex-col gap-4">
            {icon}
            <TilePreview name={pick(draft.name, locale) || t("namePlaceholder")} image={page.image?.conversions.card ?? page.image?.url} icon={draft.icon} />
          </div>
          <Field className="gap-2 sm:col-span-2">
            <FieldLabel>{t("banner")}</FieldLabel>
            <ImageUpload<{ data: T }>
              image={page.banner}
              endpoint={`${endpoint}/media/banner`}
              aspect="aspect-[3/1]"
              preview="banner_sm"
              hint={t("bannerHint")}
              className="max-w-none"
              onUploaded={({ data }) => onMedia(data)}
              onRemove={editable ? remove("banner") : undefined}
            />
          </Field>
        </>
      ) : (
        <>
          {icon}
          <p className="type-meta self-end rounded-lg border border-dashed p-3">{t("photosAfterSave")}</p>
        </>
      )}
    </SettingsSection>
  );
}

/** The page's address in both languages under its storefront section (/az/catalog/…, /ru/occasion/…). */
export function ShowcaseAddressSection({
  section,
  draft,
  original,
  onChange,
  errors,
}: {
  section: string;
  draft: Pick<ShowcaseDraft, "slug">;
  original?: Showcase["slug"];
  onChange: ShowcaseChange;
  errors: FieldErrors;
}) {
  const t = useTranslations("showcase");

  return (
    <SettingsSection icon={LinkIcon} title={t("address")} description={t("addressHint")}>
      {CONTENT_LOCALES.map((locale) => (
        <SlugField
          key={locale}
          locale={locale}
          section={section}
          value={draft.slug[locale] ?? ""}
          original={original?.[locale]}
          onChange={(value) => onChange({ slug: { ...draft.slug, [locale]: value } })}
          errors={errors}
        />
      ))}
    </SettingsSection>
  );
}

/** Search title and description with a Google preview, noindex, canonical; then the SEO text under the products. */
export function ShowcaseSeoSections({
  draft,
  onChange,
  errors,
  urls,
  seoText = true,
}: {
  /** A text page (`Page`) has no short description and no SEO text: its own text stands in for both. */
  draft: Pick<ShowcaseDraft, "name" | "seo"> & Partial<Pick<ShowcaseDraft, "description" | "seo_text">>;
  onChange: ShowcaseChange;
  errors: FieldErrors;
  urls?: Showcase["urls"];
  /** The "SEO text under the products" section. */
  seoText?: boolean;
}) {
  const t = useTranslations("showcase");
  const [previewLocale, setPreviewLocale] = useState<ContentLocale>("az");
  const setSeo = (patch: Partial<ShowcaseDraft["seo"]>) => onChange({ seo: { ...draft.seo, ...patch } });
  const previewName = pick(draft.name, previewLocale);
  const previewUrl = urls?.[previewLocale] ?? "";

  return (
    <>
      <SettingsSection icon={SearchIcon} title={t("seo")} description={t("seoHint")}>
        <TranslatableField
          label={t("seoTitle")}
          name="seo.title"
          value={draft.seo.title}
          onChange={(title) => setSeo({ title })}
          errors={errors}
          maxLength={120}
          recommended={60}
          placeholder={previewName}
          hint={t("seoTitleHint")}
          className="sm:col-span-2"
        />
        <TranslatableField
          label={t("seoDescription")}
          name="seo.description"
          value={draft.seo.description}
          onChange={(description) => setSeo({ description })}
          errors={errors}
          multiline
          maxLength={300}
          recommended={160}
          hint={t("seoDescriptionHint")}
          className="sm:col-span-2"
        />
        <div className="flex flex-col gap-2 sm:col-span-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">{t("preview")}</span>
            <div className="flex rounded-md border p-0.5 text-[11px] font-semibold uppercase">
              {CONTENT_LOCALES.map((code) => (
                <button key={code} type="button" onClick={() => setPreviewLocale(code)} className={cn("rounded px-1.5 py-0.5", code === previewLocale ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
                  {code}
                </button>
              ))}
            </div>
          </div>
          <SeoPreview
            title={pick(draft.seo.title, previewLocale) || previewName}
            url={previewUrl || `…/${previewLocale}/…`}
            description={pick(draft.seo.description, previewLocale) || pick(draft.description ?? null, previewLocale)}
          />
        </div>
        <ToggleList className="sm:col-span-2">
          <ToggleRow id="noindex" icon={SearchSlashIcon} label={t("noindex")} description={t("noindexHint")} checked={draft.seo.noindex} onChange={(noindex) => setSeo({ noindex })} />
        </ToggleList>
        <TextField
          label={t("canonical")}
          name="seo.canonical_url"
          type="url"
          value={draft.seo.canonical_url}
          onChange={(canonical_url) => setSeo({ canonical_url })}
          errors={errors}
          placeholder={previewUrl || "https://"}
          hint={t("canonicalHint")}
          className="sm:col-span-2"
        />
      </SettingsSection>

      {seoText && (
        <SettingsSection icon={FileTextIcon} title={t("seoText")} description={t("seoTextHint")} className="sm:grid-cols-1">
          <TranslatableField label={t("seoTextField")} name="seo_text" value={draft.seo_text ?? null} onChange={(seo_text) => onChange({ seo_text })} errors={errors} multiline rows={8} maxLength={10000} recommended={2000} />
        </SettingsSection>
      )}
    </>
  );
}

/** The address in one language: typed by hand or, emptied, made from the name on save. */
function SlugField({
  locale,
  section,
  value,
  original,
  onChange,
  errors,
}: {
  locale: ContentLocale;
  section: string;
  value: string;
  original?: string;
  onChange: (value: string) => void;
  errors: FieldErrors;
}) {
  const t = useTranslations("showcase");
  const name = `slug.${locale}`;
  const messages = errors[name];
  const changed = original !== undefined && value !== original;

  return (
    <Field data-invalid={messages ? true : undefined}>
      <FieldLabel htmlFor={name}>
        {t("slug")} <span className="text-[11px] font-semibold uppercase text-muted-foreground">{locale}</span>
      </FieldLabel>
      <InputGroup>
        <InputGroupAddon>
          <InputGroupText>
            /{locale}/{section}/
          </InputGroupText>
        </InputGroupAddon>
        <InputGroupInput
          id={name}
          value={value}
          onChange={(event) => onChange(event.target.value.toLowerCase().replace(/\s+/g, "-"))}
          placeholder={t("slugAuto")}
          aria-invalid={messages ? true : undefined}
          maxLength={120}
        />
        {value && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton size="icon-xs" aria-label={t("slugRegenerate")} title={t("slugRegenerate")} onClick={() => onChange("")}>
              <RotateCcwIcon />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
      {messages ? (
        <FieldError>{messages[0]}</FieldError>
      ) : (
        <FieldDescription>{changed ? t("slugChanged", { old: original || "—" }) : !value ? t("slugAutoHint") : t("slugHint")}</FieldDescription>
      )}
    </Field>
  );
}

/** How the page looks on the storefront: the home page photo tile and the compact menu chip. */
function TilePreview({ name, image, icon }: { name: string; image?: string; icon: string | null }) {
  const t = useTranslations("showcase");

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{t("tilePreview")}</span>
      <div className="flex items-end gap-4 rounded-xl border bg-muted/30 p-4">
        <div className="flex w-28 flex-col gap-1.5">
          <div className="aspect-square overflow-hidden rounded-xl bg-muted">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center text-muted-foreground/60">
                <ImageIcon className="size-6" />
              </span>
            )}
          </div>
          <span className="truncate text-center text-sm font-medium">{name}</span>
        </div>
        <span className="inline-flex max-w-40 items-center gap-1.5 rounded-full border bg-background px-3 py-1.5 text-sm shadow-xs">
          {icon && <CategoryIcon name={icon} className="size-4 text-primary" />}
          <span className="truncate">{name}</span>
        </span>
      </div>
      <p className="type-meta">{t("tilePreviewHint")}</p>
    </div>
  );
}

/** Thumbnail for list rows: the photo, else the icon, else a placeholder. */
export function ShowcaseThumb({ page, small }: { page: Pick<Showcase, "image" | "icon">; small?: boolean }) {
  const thumb = page.image?.conversions.thumb ?? page.image?.url;

  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground",
        small ? "size-9" : "size-11",
        !thumb && page.icon && "bg-primary/10 text-primary",
      )}
    >
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumb} alt="" className="size-full object-cover" />
      ) : page.icon ? (
        <CategoryIcon name={page.icon} className="size-5" />
      ) : (
        <ImageIcon className="size-4 opacity-50" />
      )}
    </span>
  );
}
