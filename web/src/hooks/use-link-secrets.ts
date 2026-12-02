"use client";

import { useEffect, useRef, useState } from "react";

/**
 * `token` and `email` of an emailed link (invitation, password reset). They come in the fragment (`#token=…`), which
 * browsers never send to a server — not to our access logs, proxies or anyone's Referer. Once read, they are wiped from
 * the address bar and history. Links from older emails still carry them in the query (`?token=…`): read those too.
 * Null until the browser has read them.
 */
export function useLinkSecrets(): { token: string; email: string } | null {
  const [secrets, setSecrets] = useState<{ token: string; email: string } | null>(null);
  // The address is wiped on the first read: a second run of the effect (React's development double run) must not
  // read the empty address after it.
  const read = useRef<{ token: string; email: string } | null>(null);

  useEffect(() => {
    if (read.current) {
      setSecrets(read.current);
      return;
    }
    const parse = (params: URLSearchParams) => ({ token: params.get("token") ?? "", email: params.get("email") ?? "" });
    const fromHash = parse(new URLSearchParams(window.location.hash.slice(1)));
    const found = fromHash.token ? fromHash : parse(new URLSearchParams(window.location.search));
    read.current = found;

    window.history.replaceState(null, "", window.location.pathname);
    setSecrets(found);
  }, []);

  return secrets;
}
