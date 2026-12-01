"use client";

import { BadgeCheckIcon, ChartLineIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FieldErrors, TextField } from "@/components/form-fields";
import { SettingsSection } from "@/components/settings-section";
import type { Settings } from "@/lib/api/types";

type Tracking = Settings["tracking"];
type Key = keyof Tracking;

const COUNTERS: { key: Key; placeholder: string }[] = [
  { key: "google_analytics", placeholder: "G-XXXXXXXXXX" },
  { key: "google_tag_manager", placeholder: "GTM-XXXXXXX" },
  { key: "yandex_metrika", placeholder: "XXXXXXXX" },
  { key: "meta_pixel", placeholder: "XXXXXXXXXXXXXXXX" },
];

const VERIFICATIONS: { key: Key; placeholder: string }[] = [
  { key: "google_verification", placeholder: '<meta name="google-site-verification" content="…" />' },
  { key: "yandex_verification", placeholder: '<meta name="yandex-verification" content="…" />' },
  { key: "bing_verification", placeholder: '<meta name="msvalidate.01" content="…" />' },
  { key: "meta_verification", placeholder: '<meta name="facebook-domain-verification" content="…" />' },
];

/**
 * Counters and site verification: the ids only. Whatever the service gave may be pasted whole (a snippet, a meta
 * tag) — the API keeps the id. The storefront builds the snippets itself; code of one's own is not taken (it would
 * run on every page, and the site's security policy lets in only these services).
 */
export function TrackingSections({ value, onChange, errors }: { value: Tracking; onChange: (patch: Partial<Tracking>) => void; errors: FieldErrors }) {
  const t = useTranslations("settings.tracking");
  const field = ({ key, placeholder }: { key: Key; placeholder: string }) => (
    <TextField
      key={key}
      label={t(`fields.${key}`)}
      name={`tracking.${key}`}
      value={value[key] ?? ""}
      onChange={(next) => onChange({ [key]: next.trim() || null })}
      errors={errors}
      placeholder={placeholder}
      hint={t(`hints.${key}`)}
      autoComplete="off"
      spellCheck={false}
      inputClassName="font-mono text-xs"
      className="sm:col-span-2"
    />
  );

  return (
    <>
      <SettingsSection icon={ChartLineIcon} title={t("counters")} description={t("countersHint")}>
        {COUNTERS.map(field)}
      </SettingsSection>
      <SettingsSection icon={BadgeCheckIcon} title={t("verification")} description={t("verificationHint")}>
        {VERIFICATIONS.map(field)}
      </SettingsSection>
    </>
  );
}
