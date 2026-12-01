"use client";

import { useTranslations } from "next-intl";
import type { CartLine } from "@/lib/cart";

/**
 * What a cart line is called: its product's name, but the mixed bouquet, once put together, is "My bouquet" in the
 * visitor's language (the catalogue keeps the call to build one).
 */
export function useLineName() {
  const t = useTranslations("mix");
  return (line: CartLine) => (line.mix ? t("mine") : line.name);
}
