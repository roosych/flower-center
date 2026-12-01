"use client";

/**
 * An Azerbaijani phone typed as "+994 (50) 123-45-67" and kept as E.164 ("+994501234567"), as the API wants it.
 * Pasted "+994 50…", "050…" or "50…" all land the same; an unfinished number is kept as typed so the API says
 * what is wrong with it.
 */
export function PhoneInput({
  id,
  value,
  onChange,
  invalid,
  autoComplete = "tel",
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  autoComplete?: string;
}) {
  return (
    <input
      id={id}
      type="tel"
      inputMode="tel"
      autoComplete={autoComplete}
      placeholder="+994 (__) ___-__-__"
      value={formatPhone(value)}
      aria-invalid={invalid || undefined}
      onChange={(event) => {
        const typed = event.target.value;
        // Backspace over ")" or "-" removes no digit: take the digit before it, or the mask puts it back.
        const shown = formatPhone(value);
        const digits = local(typed);
        onChange(toE164(typed.length < shown.length && digits === local(shown) ? digits.slice(0, -1) : typed));
      }}
      className="w-full bg-transparent text-base outline-none placeholder:text-muted/70"
    />
  );
}

/** The nine digits after +994. */
function local(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("994")) digits = digits.slice(3);
  else if (digits.startsWith("0")) digits = digits.slice(1);

  return digits.slice(0, 9);
}

function toE164(typed: string): string {
  const digits = local(typed);

  return digits ? `+994${digits}` : "";
}

export function formatPhone(value: string): string {
  const d = local(value);
  if (!d) return "";
  let out = `+994 (${d.slice(0, 2)}`;
  if (d.length >= 2) out += ")";
  if (d.length > 2) out += ` ${d.slice(2, 5)}`;
  if (d.length > 5) out += `-${d.slice(5, 7)}`;
  if (d.length > 7) out += `-${d.slice(7, 9)}`;

  return out;
}
