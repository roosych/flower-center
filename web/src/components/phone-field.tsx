"use client";

import { PhoneIcon } from "lucide-react";
import { type FieldErrors } from "@/components/form-fields";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { formatPhone, nationalDigits, toE164 } from "@/lib/phone";

/**
 * A phone input with the Azerbaijani mask "+994 (50) 123-45-67". The form gets E.164 ("+994501234567"),
 * or "" when empty. Typing "050…" or pasting "+994…" both work.
 */
export function PhoneField({
  label,
  name,
  value,
  onChange,
  errors,
  hint,
  className,
  required,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  errors?: FieldErrors;
  hint?: React.ReactNode;
  className?: string;
  required?: boolean;
}) {
  const messages = errors?.[name];

  return (
    <Field data-invalid={messages ? true : undefined} className={className}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupAddon>
          <PhoneIcon />
        </InputGroupAddon>
        <InputGroupInput
          id={name}
          name={name}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="+994 (50) 123-45-67"
          required={required}
          aria-invalid={messages ? true : undefined}
          value={formatPhone(value)}
          onChange={(event) => {
            const typed = event.target.value;
            let digits = nationalDigits(typed);
            // Backspace over ")" or "-" removes the digit before it, not just the sign.
            const native = event.nativeEvent as InputEvent;
            if (native.inputType === "deleteContentBackward" && typed.length < formatPhone(value).length && digits === nationalDigits(value)) {
              digits = digits.slice(0, -1);
            }
            onChange(toE164(digits));
          }}
        />
      </InputGroup>
      {hint && !messages && <FieldDescription>{hint}</FieldDescription>}
      {messages && <FieldError>{messages[0]}</FieldError>}
    </Field>
  );
}
