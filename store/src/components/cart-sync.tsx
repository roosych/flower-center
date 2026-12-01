"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect } from "react";
import { syncCart } from "@/lib/cart";

/** Brings the saved cart to the page's language and to today's names and photos (`syncCart`). Renders nothing. */
export function CartSync() {
  const locale = useLocale();
  const t = useTranslations("product");

  useEffect(() => {
    void syncCart(locale, (count) => t("pcs", { count }));
  }, [locale, t]);

  return null;
}
