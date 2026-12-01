"use client";

import { useTranslations } from "next-intl";
import { type LucideIcon } from "lucide-react";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Validation messages from the API, keyed by field name. */
export type FieldErrors = Record<string, string[]>;

export function TextField({
  label,
  name,
  value,
  onChange,
  errors,
  hint,
  className,
  prefix,
  suffix,
  inputClassName,
  ...props
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  errors?: FieldErrors;
  hint?: React.ReactNode;
  className?: string;
  /** Unit or symbol before the value, e.g. "$". */
  prefix?: React.ReactNode;
  /** Unit after the value, e.g. "h", "%", "min". */
  suffix?: React.ReactNode;
  /** Classes for the input itself (className styles the field wrapper). */
  inputClassName?: string;
} & Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "name" | "prefix">) {
  const messages = errors?.[name];
  const control = {
    id: name,
    name,
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value),
    "aria-invalid": messages ? true : undefined,
    className: inputClassName,
    ...props,
  };

  return (
    <Field data-invalid={messages ? true : undefined} className={className}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      {prefix || suffix ? (
        <InputGroup data-disabled={props.disabled ? true : undefined}>
          <InputGroupInput {...control} />
          {prefix && (
            <InputGroupAddon>
              <InputGroupText>{prefix}</InputGroupText>
            </InputGroupAddon>
          )}
          {suffix && (
            <InputGroupAddon align="inline-end">
              <InputGroupText>{suffix}</InputGroupText>
            </InputGroupAddon>
          )}
        </InputGroup>
      ) : (
        <Input {...control} />
      )}
      {hint && !messages && <FieldDescription>{hint}</FieldDescription>}
      {messages && <FieldError>{messages[0]}</FieldError>}
    </Field>
  );
}

/** A bordered list of switch rows; use with `ToggleRow`. */
export function ToggleList({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-col divide-y rounded-xl border bg-card", className)}>{children}</div>;
}

/**
 * One on/off option: icon, label and a one-line explanation on the left, the switch on the right.
 * `children` are shown under the row while it is on (e.g. the text for a name sign).
 */
export function ToggleRow({
  id,
  icon: Icon,
  label,
  description,
  checked,
  onChange,
  children,
  aside,
}: {
  id: string;
  icon?: LucideIcon;
  label: React.ReactNode;
  description?: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children?: React.ReactNode;
  /** Right-aligned extra before the switch, e.g. a price. */
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 p-3">
      <label htmlFor={id} className="flex cursor-pointer items-center gap-3">
        {Icon && (
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors",
              checked && "bg-primary/10 text-primary",
            )}
          >
            <Icon className="size-4" />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{label}</span>
          {description && <span className="type-meta">{description}</span>}
        </span>
        {aside && <span className="text-sm text-muted-foreground tabular-nums">{aside}</span>}
        <Switch id={id} checked={checked} onCheckedChange={onChange} />
      </label>
      {checked && children && <div className={cn(Icon && "sm:pl-11")}>{children}</div>}
    </div>
  );
}

export function SelectField({
  label,
  name,
  value,
  onChange,
  options,
  errors,
  hint,
  className,
  placeholder,
  disabled,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  /** `visual` is drawn before the label, e.g. a colour swatch. */
  options: { value: string; label: string; visual?: React.ReactNode }[];
  errors?: FieldErrors;
  hint?: React.ReactNode;
  className?: string;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  disabled?: boolean;
}) {
  const t = useTranslations("formFields");
  const messages = errors?.[name];

  return (
    <Field data-invalid={messages ? true : undefined} className={className}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Select value={value} disabled={disabled} onValueChange={(next) => next !== null && onChange(next)}>
        <SelectTrigger id={name} className="w-full" aria-invalid={messages ? true : undefined}>
          <SelectValue>
            {(current: string | null) => {
              const option = options.find((o) => o.value === current);
              return current ? (
                <span className="flex items-center gap-2">
                  {option?.visual}
                  {option?.label ?? current}
                </span>
              ) : (
                <span className="text-muted-foreground">{placeholder ?? t("select")}</span>
              );
            }}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.visual}
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {hint && !messages && <FieldDescription>{hint}</FieldDescription>}
      {messages && <FieldError>{messages[0]}</FieldError>}
    </Field>
  );
}

/** Empty input becomes null, which the API reads as "not set". */
export const orNull = (value: string) => (value.trim() === "" ? null : value.trim());
