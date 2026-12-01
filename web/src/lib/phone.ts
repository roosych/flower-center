/**
 * Azerbaijani phone numbers: shown as "+994 (50) 123-45-67", stored and sent as E.164 "+994501234567".
 * Only Azerbaijani numbers: the shop, its staff and its customers are in Azerbaijan.
 */
const CODE = "994";
const NATIONAL = 9;

/** The national digits (up to nine) of whatever was typed or pasted: "050 123 45 67", "+994501234567", "501234567". */
export function nationalDigits(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith(CODE) && (raw.trim().startsWith("+") || digits.length > NATIONAL)) digits = digits.slice(CODE.length);

  return digits.replace(/^0/, "").slice(0, NATIONAL);
}

/** "+994501234567" from national digits; "" while nothing was typed. */
export const toE164 = (national: string) => (national ? `+${CODE}${national}` : "");

/** "+994 (50) 123-45-67", grouped as far as the digits go. */
export function formatPhone(value: string | null | undefined): string {
  if (!value) return "";
  const d = nationalDigits(value);
  if (!d) return "";
  let out = `+${CODE} (${d.slice(0, 2)}`;
  if (d.length >= 2) out += ")";
  if (d.length > 2) out += ` ${d.slice(2, 5)}`;
  if (d.length > 5) out += `-${d.slice(5, 7)}`;
  if (d.length > 7) out += `-${d.slice(7, 9)}`;

  return out;
}

export const isCompletePhone = (value: string) => nationalDigits(value).length === NATIONAL;
