"use client";

import { useTranslations } from "next-intl";

/**
 * How the page will look in Google's results: title, address, description, cut where Google cuts them
 * (about 60 and 160 characters).
 */
export function SeoPreview({ title, url, description }: { title: string; url: string; description: string }) {
  const t = useTranslations("seoPreview");
  const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

  return (
    <div className="flex flex-col gap-1 rounded-xl border bg-card p-4" aria-label={t("label")}>
      <span className="type-meta">{t("label")}</span>
      <span className="truncate text-xs text-muted-foreground">{url}</span>
      <span className="text-lg leading-snug text-[#1a0dab] dark:text-[#8ab4f8]">{cut(title || t("noTitle"), 60)}</span>
      <span className="text-sm text-muted-foreground">{description ? cut(description, 160) : t("noDescription")}</span>
    </div>
  );
}
