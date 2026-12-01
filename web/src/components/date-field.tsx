"use client";

import { format, isValid, parse } from "date-fns";
import { CalendarIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { FieldErrors } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DATE_FORMAT } from "@/lib/format";

const ISO = "yyyy-MM-dd";

/** "02111988" → "02.11.1988" as the digits come. */
function maskDate(raw: string) {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join(".");
}

/**
 * A date typed as 02.11.1988 or picked in the calendar (month and year dropdowns, so a birthday is
 * two clicks away). The value is ISO "1988-11-02", or "" when empty.
 */
export function DateField({
  label,
  name,
  value,
  onChange,
  errors,
  hint,
  className,
  minDate,
  maxDate,
  required,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  errors?: FieldErrors;
  hint?: React.ReactNode;
  className?: string;
  minDate?: Date;
  maxDate?: Date;
  required?: boolean;
}) {
  const t = useTranslations("dateField");
  const messages = errors?.[name];
  const selected = value ? parse(value, ISO, new Date()) : undefined;
  const [open, setOpen] = useState(false);
  // What is in the box while typing: shown as typed until it is a whole valid date.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (selected ? format(selected, DATE_FORMAT) : "");
  const thisYear = new Date().getFullYear();

  const pick = (date: Date | undefined) => {
    setDraft(null);
    onChange(date ? format(date, ISO) : "");
    setOpen(false);
  };

  return (
    <Field data-invalid={messages ? true : undefined} className={className}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <InputGroup>
          <InputGroupInput
            id={name}
            name={name}
            inputMode="numeric"
            placeholder={t("placeholder")}
            required={required}
            aria-invalid={messages ? true : undefined}
            value={shown}
            onChange={(event) => {
              const masked = maskDate(event.target.value);
              setDraft(masked);
              if (masked === "") onChange("");
              const date = parse(masked, DATE_FORMAT, new Date());
              if (masked.length === 10 && isValid(date)) {
                onChange(format(date, ISO));
                setDraft(null);
              }
            }}
            onBlur={() => setDraft(null)}
          />
          <InputGroupAddon align="inline-end">
            {value && (
              <InputGroupButton size="icon-xs" aria-label={t("clear")} onClick={() => pick(undefined)}>
                <XIcon />
              </InputGroupButton>
            )}
            <PopoverTrigger render={<InputGroupButton size="icon-xs" aria-label={t("pick")} />}>
              <CalendarIcon />
            </PopoverTrigger>
          </InputGroupAddon>
        </InputGroup>
        <PopoverContent align="end" className="w-auto p-0">
          <Calendar
            mode="single"
            selected={selected}
            onSelect={pick}
            defaultMonth={selected}
            captionLayout="dropdown"
            disabled={[...(minDate ? [{ before: minDate }] : []), ...(maxDate ? [{ after: maxDate }] : [])]}
            startMonth={minDate ?? new Date(thisYear - 100, 0)}
            endMonth={maxDate ?? new Date(thisYear + 5, 11)}
          />
          <div className="flex justify-between border-t p-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => pick(new Date())}>
              {t("today")}
            </Button>
            {value && (
              <Button type="button" size="sm" variant="ghost" onClick={() => pick(undefined)}>
                {t("clear")}
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
      {hint && !messages && <FieldDescription>{hint}</FieldDescription>}
      {messages && <FieldError>{messages[0]}</FieldError>}
    </Field>
  );
}
