"use client";

import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { FieldErrors } from "@/components/form-fields";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ProductAttribute } from "@/lib/api/types";
import { type ContentLocale, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";

/** Chosen values per attribute id; a number attribute keeps its number as typed. */
export type AttributeChoice = Record<number, { value_ids: number[]; number: string }>;

/** The product's characteristics: each attribute drawn as it is chosen (one, several, colours, a number). */
export function ProductAttributes({
  attributes,
  value,
  onChange,
  errors,
}: {
  attributes: ProductAttribute[];
  value: AttributeChoice;
  onChange: (value: AttributeChoice) => void;
  errors: FieldErrors;
}) {
  const t = useTranslations("productForm");
  const locale = useLocale() as ContentLocale;
  if (attributes.length === 0) {
    return (
      <p className="type-meta rounded-lg border border-dashed p-3">
        {t("noAttributes")}{" "}
        <Link href="/attributes/new" className="underline underline-offset-2">
          {t("createAttribute")}
        </Link>
      </p>
    );
  }
  const errorFor = (index: number) => Object.entries(errors).find(([key]) => key.startsWith(`attributes.${index}.`))?.[1]?.[0];
  // The API reports errors by the position among the attributes sent (those with something chosen).
  const sent = attributes.filter((a) => (value[a.id]?.value_ids.length ?? 0) > 0 || value[a.id]?.number);

  return (
    <div className="flex flex-col divide-y">
      {attributes.map((attribute) => {
        const current = value[attribute.id] ?? { value_ids: [], number: "" };
        const set = (patch: Partial<typeof current>) => onChange({ ...value, [attribute.id]: { ...current, ...patch } });
        const toggle = (id: number) =>
          set({
            value_ids:
              attribute.type === "select" ? (current.value_ids[0] === id ? [] : [id]) : current.value_ids.includes(id) ? current.value_ids.filter((v) => v !== id) : [...current.value_ids, id],
          });
        const error = errorFor(sent.indexOf(attribute));

        return (
          <div key={attribute.id} className="grid gap-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[12rem_1fr]">
            <span className="pt-1.5 text-sm font-medium">
              {pick(attribute.name, locale)}
              {!attribute.is_filterable && <span className="type-meta block font-normal">{t("notFilter")}</span>}
            </span>
            <div className="flex flex-col gap-1">
              {attribute.type === "number" ? (
                <div className="relative w-40">
                  <Input
                    inputMode="decimal"
                    value={current.number}
                    onChange={(e) => set({ number: e.target.value.replace(/[^\d.,]/g, "") })}
                    className="pr-10 tabular-nums"
                    aria-label={pick(attribute.name, locale)}
                  />
                  {attribute.unit && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{pick(attribute.unit, locale)}</span>}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5" role={attribute.type === "select" ? "radiogroup" : "group"}>
                  {attribute.values.map((option) => {
                    const on = current.value_ids.includes(option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role={attribute.type === "select" ? "radio" : "checkbox"}
                        aria-checked={on}
                        onClick={() => toggle(option.id)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-sm transition-colors hover:bg-muted",
                          on && "border-primary bg-primary/10 text-foreground ring-1 ring-primary",
                        )}
                      >
                        {pick(option.name, locale)}
                        {on && attribute.type !== "select" && <CheckIcon className="size-3.5" />}
                      </button>
                    );
                  })}
                  {attribute.values.length === 0 && <span className="type-meta">{t("noValues")}</span>}
                </div>
              )}
              {error && <FieldError>{error}</FieldError>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
