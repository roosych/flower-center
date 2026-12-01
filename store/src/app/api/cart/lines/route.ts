import type { NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { SERVER_HEADERS } from "@/lib/api";
import { visitorIp } from "@/lib/visitor";

const API = process.env.API_URL ?? "http://localhost:8090";

/**
 * The visitor's cart products as the site shows them today (`?ids=1,2,3&locale=az`): name, address, thumbnail and
 * the names of the choices in the page's language. Asked once per page load and on a change of language
 * (`lib/cart.ts`), limited per visitor by the API.
 */
export async function GET(incoming: NextRequest) {
  const ids = incoming.nextUrl.searchParams.get("ids") ?? "";
  const locale = incoming.nextUrl.searchParams.get("locale") ?? "";
  if (!/^\d+(,\d+){0,49}$/.test(ids) || !(routing.locales as readonly string[]).includes(locale)) return Response.json({ message: "Bad request" }, { status: 422 });
  const client = visitorIp(incoming);

  try {
    const response = await fetch(`${API}/api/v1/store/products/cart?ids=${ids}&locale=${locale}`, {
      headers: { Accept: "application/json", ...SERVER_HEADERS, ...(client ? { "X-Visitor-Ip": client } : {}) },
      cache: "no-store",
    });

    return new Response(await response.text(), { status: response.status, headers: { "Content-Type": "application/json" } });
  } catch {
    return Response.json({ message: "" }, { status: 502 });
  }
}
