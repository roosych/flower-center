/** The catalog's filters, shared by the list (server) and the filter panel (browser). */

export const SORTS = ["popular", "price", "-price", "new"] as const;
export type Sort = (typeof SORTS)[number];

/** The list's filters as they are in the address (price in whole manats). */
export type Filters = { sort: Sort; sale: boolean; colors: string[]; priceFrom: string; priceTo: string; /** The search's words (the search page). */ q?: string };

/** The address of a list with these filters (always the first page). */
export function filtersHref(path: string, f: Filters) {
  const query = new URLSearchParams();
  if (f.q) query.set("q", f.q);
  if (f.sort !== "popular") query.set("sort", f.sort);
  if (f.sale) query.set("sale", "1");
  if (f.colors.length) query.set("color", f.colors.join(","));
  if (f.priceFrom) query.set("price_from", f.priceFrom);
  if (f.priceTo) query.set("price_to", f.priceTo);
  const qs = query.toString();
  return qs ? `${path}?${qs}` : path;
}
