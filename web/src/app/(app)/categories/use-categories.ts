import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { api } from "@/lib/api/client";
import type { Category } from "@/lib/api/types";
import { type ContentLocale, pick } from "@/lib/translations";

export const CATEGORIES_KEY = ["categories"] as const;

/** The whole catalog tree (flat, top categories each followed by their subcategories). */
export function useCategories(enabled = true) {
  return useQuery({
    queryKey: CATEGORIES_KEY,
    queryFn: async () => (await api<{ data: Category[] }>("/categories")).data,
    enabled,
  });
}

/** A category's name in the panel's language (the content languages are the same two). */
export function useCategoryName() {
  const locale = useLocale() as ContentLocale;
  return (category: Pick<Category, "name">) => pick(category.name, locale);
}
