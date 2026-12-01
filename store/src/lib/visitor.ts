import "server-only";
import type { NextRequest } from "next/server";

/** A request from this site's own page: the browser says so (`Sec-Fetch-Site`), or at least its `Origin` is this host. */
export function fromThisSite(request: NextRequest): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return origin !== null && host !== null && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** The address the proxy in front of the site saw: `X-Real-IP`, else the last hop of `X-Forwarded-For` (the proxy's). */
export function visitorIp(request: NextRequest): string | null {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const hops = request.headers.get("x-forwarded-for")?.split(",").map((hop) => hop.trim()).filter(Boolean);

  return hops?.at(-1) ?? null;
}
