"use client";

import { CameraIcon, MegaphoneIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { type FieldErrors, TextField, ToggleList, ToggleRow } from "@/components/form-fields";
import { ColorField } from "@/components/color-field";
import { SettingsSection } from "@/components/settings-section";
import { TranslatableField } from "@/components/translatable-field";
import type { Settings } from "@/lib/api/types";
import { textOn } from "@/lib/colors";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";

type Marketing = Settings["marketing"];

/** The bar on top of every storefront page: "Flowers last 5 days! Or we replace the bouquet!". */
export function AnnouncementSection({ value, onChange, errors }: { value: Marketing; onChange: (patch: Partial<Marketing>) => void; errors: FieldErrors }) {
  const t = useTranslations("settings");
  const [locale, setLocale] = useState<ContentLocale>(useLocale() as ContentLocale);
  const text = pick(value.announcement_text, locale);

  return (
    <SettingsSection icon={MegaphoneIcon} title={t("announcement")} description={t("announcementHint")}>
      <ToggleList className="sm:col-span-2">
        <ToggleRow id="announcement_enabled" label={t("announcementOn")} description={t("announcementOnHint")} checked={value.announcement_enabled} onChange={(announcement_enabled) => onChange({ announcement_enabled })} />
      </ToggleList>
      <TranslatableField label={t("announcementText")} name="marketing.announcement_text" value={value.announcement_text} onChange={(announcement_text) => onChange({ announcement_text })} errors={errors} maxLength={120} recommended={60} className="sm:col-span-2" />
      <TextField
        label={t("announcementLink")}
        name="marketing.announcement_link"
        value={value.announcement_link ?? ""}
        onChange={(link) => onChange({ announcement_link: link.trim() || null })}
        errors={errors}
        placeholder="/az/catalog/guller"
        hint={t("announcementLinkHint")}
      />
      <ColorField
        label={t("announcementColor")}
        value={value.announcement_color}
        onChange={(announcement_color) => onChange({ announcement_color })}
        hint={t("announcementColorHint")}
        error={errors["marketing.announcement_color"]?.[0]}
      />
      <div className="flex flex-col gap-2 sm:col-span-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">{t("livePreview")}</span>
          <LocaleSwitch value={locale} onChange={setLocale} />
        </div>
        <div className={cn("overflow-hidden rounded-lg border", !value.announcement_enabled && "opacity-50")}>
          <div className="px-4 py-2 text-center text-sm font-semibold" style={{ backgroundColor: value.announcement_color, color: textOn(value.announcement_color) }}>
            {text || "…"}
          </div>
          <div className="flex h-10 items-center gap-3 bg-card px-4">
            <span className="h-3 w-16 rounded bg-muted" />
            <span className="h-2 w-24 rounded bg-muted" />
            <span className="ml-auto h-2 w-10 rounded bg-muted" />
          </div>
        </div>
        {!value.announcement_enabled && <p className="type-meta">{t("announcementOffPreview")}</p>}
      </div>
    </SettingsSection>
  );
}

/** Under the price of flowers on the site (not add-ons): the bouquet is made by hand and may differ from its photo. */
export function PhotoNoteSection({ value, onChange, errors }: { value: Marketing; onChange: (patch: Partial<Marketing>) => void; errors: FieldErrors }) {
  const t = useTranslations("settings");

  return (
    <SettingsSection icon={CameraIcon} title={t("photoNote")} description={t("photoNoteHint")} className="sm:grid-cols-1">
      <TranslatableField
        label={t("photoNoteText")}
        name="marketing.photo_note"
        value={value.photo_note}
        onChange={(photo_note) => onChange({ photo_note })}
        errors={errors}
        multiline
        rows={3}
        maxLength={300}
        hint={t("photoNoteTextHint")}
      />
    </SettingsSection>
  );
}

function LocaleSwitch({ value, onChange }: { value: ContentLocale; onChange: (locale: ContentLocale) => void }) {
  return (
    <div className="flex rounded-md border p-0.5 text-[11px] font-semibold uppercase">
      {(["az", "ru"] as const).map((code) => (
        <button key={code} type="button" onClick={() => onChange(code)} className={cn("rounded px-1.5 py-0.5", code === value ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
          {code}
        </button>
      ))}
    </div>
  );
}
