/**
 * Money comes from the API in qəpik (1 ₼ = 100 qəpik). Shown the Azerbaijani way: "49 ₼", "49,90 ₼",
 * thousands with a space ("1 250 ₼").
 */
export function formatMoney(qepik: number): string {
  const manat = qepik / 100;
  const whole = Number.isInteger(manat);
  const text = manat
    .toLocaleString("ru-RU", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })
    .replace(/\s/g, " ");

  return `${text} ₼`;
}

/**
 * A flower by the stem, priced as the API's App\Support\Pricing does (keep the two the same): stems × the
 * height's price per stem + the wrapping; a sale takes its percent off the whole, rounded to whole manats.
 * Only for showing: the order is always priced again on the server.
 */
export function stemPrice(stems: number, stemPrice: number, packagingPrice: number, salePercent: number | null) {
  const base = stems * stemPrice + packagingPrice;
  const price = salePercent ? Math.round((base * (100 - salePercent)) / 100 / 100) * 100 : base;

  return { base, price };
}

/**
 * The mixed bouquet, priced as the API's App\Support\Pricing::mix does (keep the two the same): each flower stems ×
 * its height's price with that flower's own sale, plus the wrapping; with any sale the whole is rounded to whole
 * manats. Only for showing.
 */
export function mixPrice(flowers: { stems: number; stemPrice: number; salePercent: number | null }[], packagingPrice: number) {
  let base = packagingPrice;
  let exact = packagingPrice;
  let onSale = false;
  for (const f of flowers) {
    const sum = f.stems * f.stemPrice;
    base += sum;
    exact += f.salePercent ? (sum * (100 - f.salePercent)) / 100 : sum;
    onSale ||= Boolean(f.salePercent);
  }
  const price = onSale ? Math.round(exact / 100) * 100 : base;

  return { base, price: Math.min(price, base) };
}
