"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";

type LiveSearch = { query: string; setQuery: (query: string) => void };

const Context = createContext<LiveSearch>({ query: "", setQuery: () => {} });

/**
 * What the visitor is typing in the live search, shared by the header's field (wide screens) and the field on the
 * page (phone), and read by the page's middle (SearchArea) to show the products found in place of the page.
 * Going to another page ends the search — but not opening a product over the results (its address changes too),
 * so closing the product returns to them.
 */
export function LiveSearchProvider({ children }: { children: React.ReactNode }) {
  const [query, setQuery] = useState("");
  const pathname = usePathname();
  const origin = useRef(pathname);

  useEffect(() => {
    if (pathname.includes("/product/")) return;
    if (pathname !== origin.current) setQuery("");
    origin.current = pathname;
  }, [pathname]);

  return <Context.Provider value={{ query, setQuery }}>{children}</Context.Provider>;
}

export function useLiveSearch() {
  return useContext(Context);
}
