/**
 * Money comes from the API in qəpik (1 ₼ = 100 qəpik). Shown the Azerbaijani way: "49 ₼", "49,90 ₼",
 * thousands with a space ("1 250 ₼").
 */
export function formatMoney(qepik: number | null | undefined): string {
  if (qepik === null || qepik === undefined) return "—";
  const manat = qepik / 100;
  const whole = Number.isInteger(manat);
  const text = manat.toLocaleString("ru-RU", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).replace(/ /g, " ");
  return `${text} ₼`;
}

/** Manats as typed ("49", "49,9", "49.90") to qəpik; null when empty or not a number. */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (clean === "") return null;
  const value = Number(clean);
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
}

/** Qəpik to the text in a money input ("4990" → "49,90", "5000" → "50"). */
export function moneyInput(qepik: number | null | undefined): string {
  if (qepik === null || qepik === undefined) return "";
  return qepik % 100 === 0 ? String(qepik / 100) : (qepik / 100).toFixed(2).replace(".", ",");
}
