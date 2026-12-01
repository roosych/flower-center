"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

/**
 * A list's search, filters, sort and page, kept in the address: a filtered list can be bookmarked or
 * sent to a colleague, and Back returns to the same view. Defaults stay out of the address.
 */
export function useListParams<F extends Record<string, string>>(defaults: F & { sort: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const values = useMemo(() => {
    const read = { ...defaults } as F & { sort: string };
    for (const key of Object.keys(defaults) as (keyof typeof read)[]) {
      const value = params.get(String(key));
      if (value !== null) (read as Record<string, string>)[String(key)] = value;
    }
    return read;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const page = Math.max(1, Number(params.get("page")) || 1);

  const write = useCallback(
    (changes: Record<string, string | number | null | undefined>) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(changes)) {
        const fallback = key === "page" ? "1" : (defaults as Record<string, string>)[key];
        if (value === undefined) continue;
        if (value === null || String(value) === fallback || value === "") next.delete(key);
        else next.set(key, String(value));
      }
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params, pathname, router],
  );

  /** Any change but the page itself starts again from the first page. */
  const set = useCallback((changes: Partial<F & { sort: string }>) => write({ ...changes, page: null }), [write]);
  const setPage = useCallback((value: number) => write({ page: value }), [write]);
  const reset = useCallback(() => {
    const cleared = Object.fromEntries(Object.keys(defaults).filter((key) => key !== "sort").map((key) => [key, null]));
    write({ ...cleared, page: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [write]);
  const filtered = Object.keys(defaults).some((key) => key !== "sort" && values[key] !== defaults[key]);

  return { values, page, set, setPage, reset, filtered };
}

/**
 * The spatie/laravel-query-builder query for a list: `filter[key]=value` for each set filter, the sort and the page.
 * Empty values and "all" are left out.
 */
export function listQuery(filters: Record<string, string>, extra: Record<string, string | number> = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== "" && value !== "all") query.set(`filter[${key}]`, value);
  }
  for (const [key, value] of Object.entries(extra)) query.set(key, String(value));

  return query.toString();
}
