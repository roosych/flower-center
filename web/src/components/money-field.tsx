"use client";

import { useState } from "react";
import { type FieldErrors, TextField } from "@/components/form-fields";
import { moneyInput, parseMoney } from "@/lib/money";

/** A price in manats typed with a comma or a dot, kept in qəpik as the API wants it. */
export function MoneyField({
  label,
  name,
  value,
  onChange,
  errors,
  hint,
  className,
  placeholder,
  ...props
}: {
  label: string;
  name: string;
  value: number | null;
  onChange: (qepik: number | null) => void;
  errors?: FieldErrors;
  hint?: React.ReactNode;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [text, setText] = useState(moneyInput(value));
  const [seen, setSeen] = useState(value);
  // Follow a value changed from outside, but not the one just typed ("49," stays as typed).
  if (seen !== value && parseMoney(text) !== value) {
    setSeen(value);
    setText(moneyInput(value));
  }

  return (
    <TextField
      label={label}
      name={name}
      value={text}
      onChange={(next) => {
        const cleaned = next.replace(/[^\d.,\s]/g, "");
        setText(cleaned);
        const parsed = parseMoney(cleaned);
        setSeen(parsed);
        onChange(parsed);
      }}
      errors={errors}
      hint={hint}
      className={className}
      placeholder={placeholder ?? "0"}
      inputMode="decimal"
      suffix="₼"
      inputClassName="tabular-nums"
      {...props}
    />
  );
}
