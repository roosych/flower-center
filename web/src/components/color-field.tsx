"use client";

import { useState } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { isHexColor } from "@/lib/colors";

/**
 * Any colour: the round swatch opens the system's colour picker, the field takes a code typed or pasted (#E0195F).
 * The value is always #RRGGBB in capitals; a half-typed code is kept in the field until it is whole.
 */
export function ColorField({
  label,
  value,
  onChange,
  hint,
  error,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  hint?: React.ReactNode;
  error?: string;
}) {
  const [text, setText] = useState(value);
  // A colour picked on the swatch (or loaded) replaces what is in the field.
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setText(value);
  }

  const type = (raw: string) => {
    const next = (raw.startsWith("#") ? raw : `#${raw}`).toUpperCase().slice(0, 7);
    setText(next);
    if (isHexColor(next)) onChange(next);
  };

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex items-center gap-3">
        <label className="relative size-10 shrink-0 cursor-pointer overflow-hidden rounded-full border shadow-xs ring-offset-2 focus-within:ring-2 focus-within:ring-ring" style={{ backgroundColor: value }} title={value}>
          <input type="color" value={value.toLowerCase()} onChange={(e) => onChange(e.target.value.toUpperCase())} className="absolute inset-0 cursor-pointer opacity-0" aria-label={label} />
        </label>
        <Input value={text} onChange={(e) => type(e.target.value)} onBlur={() => setText(value)} maxLength={7} spellCheck={false} className="w-28 font-mono uppercase" aria-label={`${label}, HEX`} />
      </div>
      {hint && <FieldDescription>{hint}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}
