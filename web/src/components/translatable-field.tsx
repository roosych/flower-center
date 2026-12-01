"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import type { FieldErrors } from "@/components/form-fields";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CONTENT_LOCALES, type ContentLocale, type Translated } from "@/lib/translations";
import { cn } from "@/lib/utils";

/**
 * A text in Azerbaijani and Russian: one box, AZ | RU switch beside the label. Azerbaijani is required when
 * the field is; an empty Russian shows the Azerbaijani text as its placeholder, since that is what the
 * storefront will show. A language with an error is marked and opened first.
 */
export function TranslatableField({
  label,
  name,
  value,
  onChange,
  errors,
  hint,
  required,
  multiline,
  rows = 3,
  maxLength,
  recommended,
  placeholder,
  className,
}: {
  label: string;
  name: string;
  value: Translated | null;
  onChange: (value: Translated) => void;
  errors?: FieldErrors;
  hint?: React.ReactNode;
  /** Azerbaijani must be filled. */
  required?: boolean;
  multiline?: boolean;
  /** Height of a multiline box. */
  rows?: number;
  maxLength?: number;
  /** A soft limit shown in the counter (e.g. 60 for a search title); turns amber past it. */
  recommended?: number;
  placeholder?: string;
  className?: string;
}) {
  const t = useTranslations("translatable");
  const errorFor = (locale: ContentLocale) => errors?.[`${name}.${locale}`] ?? (locale === "az" ? errors?.[name] : undefined);
  const firstWithError = CONTENT_LOCALES.find((locale) => errorFor(locale));
  const [chosen, setChosen] = useState<ContentLocale>("az");
  const [seenErrors, setSeenErrors] = useState(errors);
  if (seenErrors !== errors) {
    setSeenErrors(errors);
    if (firstWithError) setChosen(firstWithError);
  }
  const locale = chosen;
  const text = value?.[locale] ?? "";
  const messages = errorFor(locale);
  const id = `${name}.${locale}`;
  const limit = recommended ?? maxLength;

  const control = {
    id,
    name: id,
    value: text,
    maxLength,
    lang: locale,
    required: required && locale === "az",
    "aria-invalid": messages ? true : undefined,
    placeholder: locale !== "az" && value?.az ? t("fallback", { text: value.az }) : placeholder,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [locale]: event.target.value }),
  };

  return (
    <Field data-invalid={messages ? true : undefined} className={className}>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id}>
          {label}
          {required && <span className="text-muted-foreground" title={t("azRequired")}>*</span>}
        </FieldLabel>
        <div className="flex rounded-md border p-0.5 text-[11px] font-semibold uppercase" role="tablist" aria-label={t("language")}>
          {CONTENT_LOCALES.map((code) => {
            const filled = Boolean(value?.[code]?.trim());
            return (
              <button
                key={code}
                type="button"
                role="tab"
                aria-selected={code === locale}
                onClick={() => setChosen(code)}
                className={cn(
                  "flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors",
                  code === locale ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {code}
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 rounded-full",
                    errorFor(code) ? "bg-destructive" : filled ? "bg-status-success" : code === "az" && required ? "bg-status-warning" : "bg-muted-foreground/30",
                  )}
                />
              </button>
            );
          })}
        </div>
      </div>
      {multiline ? <Textarea rows={rows} {...control} style={{ minHeight: `${rows * 1.5 + 1}rem` }} /> : <Input {...control} />}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {messages ? (
            <FieldError>{messages[0]}</FieldError>
          ) : locale !== "az" && !text && value?.az ? (
            <FieldDescription>{t("fallbackHint")}</FieldDescription>
          ) : (
            hint && <FieldDescription>{hint}</FieldDescription>
          )}
        </div>
        {limit && (
          <span className={cn("type-meta shrink-0 tabular-nums", recommended && text.length > recommended && "text-status-warning-foreground")}>
            {text.length}/{limit}
          </span>
        )}
      </div>
    </Field>
  );
}
