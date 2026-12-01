"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AppWindowIcon, ImageIcon, PaletteIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { ColorField } from "@/components/color-field";
import type { FieldErrors } from "@/components/form-fields";
import { ImageUpload } from "@/components/image-upload";
import { SettingsSection } from "@/components/settings-section";
import { api } from "@/lib/api/client";
import type { Settings } from "@/lib/api/types";
import { contrast, textOn } from "@/lib/colors";

/** The logo: uploaded at once (not with "Save"), shown on the storefront and in the panel. */
export function LogoSection({ logo }: { logo: Settings["logo"] }) {
  const t = useTranslations("settings");
  const queryClient = useQueryClient();
  // The sidebar's and the sign-in page's logo follows at once.
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["brand"] });

  return (
    <SettingsSection icon={ImageIcon} title={t("logo")} description={t("logoHint")} className="sm:grid-cols-1">
      <ImageUpload<{ data: Settings }>
        image={logo}
        endpoint="/settings/logo"
        preview="site"
        aspect="aspect-[3/1]"
        contain
        hint={t("logoSize")}
        onUploaded={({ data }) => {
          queryClient.setQueryData(["settings"], data);
          refresh();
        }}
        onRemove={async () => {
          await api("/settings/logo", { method: "DELETE" });
          queryClient.setQueryData<Settings>(["settings"], (current) => current && { ...current, logo: null });
          refresh();
        }}
      />
    </SettingsSection>
  );
}

/**
 * The icon of the site's and the panel's browser tab and of a phone's home screen: uploaded at once, cut square from
 * the middle. Also the round mark beside the shop's name where there is no logo.
 */
export function FaviconSection({ favicon }: { favicon: Settings["favicon"] }) {
  const t = useTranslations("settings");
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["brand"] });

  return (
    <SettingsSection icon={AppWindowIcon} title={t("favicon")} description={t("faviconHint")} className="sm:grid-cols-1">
      <ImageUpload<{ data: Settings }>
        image={favicon}
        endpoint="/settings/favicon"
        preview="icon"
        aspect="aspect-square"
        side
        hint={t("faviconSize")}
        onUploaded={({ data }) => {
          queryClient.setQueryData(["settings"], data);
          refresh();
        }}
        onRemove={async () => {
          await api("/settings/favicon", { method: "DELETE" });
          queryClient.setQueryData<Settings>(["settings"], (current) => current && { ...current, favicon: null });
          refresh();
        }}
      />
    </SettingsSection>
  );
}

/** The storefront's accent: buttons, sale prices, "−N%". Saved with the rest; the preview draws it as the site will. */
export function AccentSection({ value, onChange, errors }: { value: Settings["brand"]; onChange: (patch: Partial<Settings["brand"]>) => void; errors: FieldErrors }) {
  const t = useTranslations("settings");
  const accent = value.accent_color;
  const ink = textOn(accent);
  // Sale prices and links are accent text on white: below 3:1 they are hard to read.
  const pale = contrast(accent, "#FFFFFF") < 3;

  return (
    <SettingsSection icon={PaletteIcon} title={t("accent")} description={t("accentHint")}>
      <ColorField label={t("accentColor")} value={accent} onChange={(accent_color) => onChange({ accent_color })} hint={t("accentColorHint")} error={errors["brand.accent_color"]?.[0]} />
      <div className="flex flex-col gap-2 sm:col-span-2">
        <span className="text-sm font-medium">{t("livePreview")}</span>
        <div className="flex flex-wrap items-center gap-4 rounded-lg border bg-[#f1f1f1] p-4">
          <div className="flex w-40 flex-col gap-2 rounded-2xl bg-white p-3">
            <div className="relative aspect-square rounded-xl bg-muted">
              <span className="absolute bottom-2 left-2 rounded-md px-1.5 py-0.5 text-xs font-bold" style={{ backgroundColor: accent, color: ink }}>
                −20%
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-bold" style={{ color: accent }}>
                36 ₼
              </span>
              <span className="text-xs text-muted-foreground line-through">45 ₼</span>
            </div>
          </div>
          <span className="rounded-2xl px-6 py-3 font-bold" style={{ backgroundColor: accent, color: ink }}>
            {t("accentButton")}
          </span>
        </div>
        {pale && (
          <p className="flex items-center gap-1.5 text-sm text-amber-700 dark:text-amber-400">
            <TriangleAlertIcon className="size-4 shrink-0" />
            {t("accentPale")}
          </p>
        )}
      </div>
    </SettingsSection>
  );
}
