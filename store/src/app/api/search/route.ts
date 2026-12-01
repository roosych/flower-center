import type { NextRequest } from "next/server";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { SERVER_HEADERS } from "@/lib/api";
import { visitorIp } from "@/lib/visitor";

const API = process.env.API_URL ?? "http://localhost:8090";

/** As many as the live search shows; the rest on the search page ("Show all N"). Same in components/search-area.tsx. */
const LIVE_LIMIT = 24;

/**
 * The live search (`?q=&locale=`): the first products found, asked by the browser as the visitor types
 * (components/search-area.tsx). Only reads; limited per visitor by the API.
 */
export async function GET(incoming: NextRequest) {
  const params = incoming.nextUrl.searchParams;
  const q = (params.get("q") ?? "").trim();
  const locale = params.get("locale") ?? "";
  if (!q || q.length > 100 || !hasLocale(routing.locales, locale)) return Response.json({ message: "Bad query" }, { status: 422 });
  const client = visitorIp(incoming);
  const query = new URLSearchParams({ locale, q, per_page: String(LIVE_LIMIT) });

  try {
    const response = await fetch(`${API}/api/v1/store/products?${query}`, {
      headers: { Accept: "application/json", "Accept-Language": locale, ...SERVER_HEADERS, ...(client ? { "X-Visitor-Ip": client } : {}) },
      cache: "no-store",
    });

    return new Response(await response.text(), { status: response.status, headers: { "Content-Type": "application/json" } });
  } catch {
    return Response.json({ message: "" }, { status: 502 });
  }
}
