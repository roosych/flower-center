import type { NextRequest } from "next/server";
import { SERVER_HEADERS } from "@/lib/api";
import { fromThisSite, visitorIp } from "@/lib/visitor";

/**
 * The checkout's way to the API: the browser never calls the API itself. A route handler, not server actions: an
 * action goes to the page's current address, and a product opened over the checkout (`/ru/product/…`) does not
 * know the checkout's actions, so the sum stopped updating there. Nothing is cached, every answer is today's.
 * The visitor's address goes along (`X-Visitor-Ip`, believed by the API only with the site's key): the API limits
 * placing orders by it, and every customer would otherwise share the storefront server's one address. It is the
 * address the proxy in front of the site saw (`X-Real-IP`, else the last hop of `X-Forwarded-For` — the one the
 * proxy added; what the visitor sent in that header comes before it). The site must not be reachable around the proxy.
 *
 * Only this site's own pages may call it (`Sec-Fetch-Site` / `Origin`), with a JSON body: another site must not
 * place orders through its visitors' browsers.
 */
const API = process.env.API_URL ?? "http://localhost:8090";
const LOCALES = ["az", "ru"];

type Body = { locale?: string; request?: unknown; zone?: number | null; date?: string };

export async function POST(incoming: NextRequest, { params }: RouteContext<"/api/checkout/[op]">) {
  if (!fromThisSite(incoming)) return Response.json({ message: "Forbidden" }, { status: 403 });
  if (!incoming.headers.get("content-type")?.startsWith("application/json")) return Response.json({ message: "Unsupported" }, { status: 415 });
  const { op } = await params;
  const body = (await incoming.json().catch(() => ({}))) as Body;
  const locale = LOCALES.includes(body.locale ?? "") ? body.locale! : "az";
  const zone = typeof body.zone === "number" ? `&zone=${body.zone}` : "";

  const target =
    op === "quote" ? { method: "POST", path: "orders/quote", payload: body.request }
    : op === "place" ? { method: "POST", path: "orders", payload: body.request }
    : op === "days" ? { method: "GET", path: `delivery/days?days=14${zone}` }
    : op === "slots" && body.date ? { method: "GET", path: `delivery/slots?date=${encodeURIComponent(body.date)}${zone}` }
    : null;
  if (!target) return Response.json({ message: "Not found" }, { status: 404 });

  const client = visitorIp(incoming);
  const separator = target.path.includes("?") ? "&" : "?";
  try {
    const response = await fetch(`${API}/api/v1/store/${target.path}${separator}locale=${locale}`, {
      method: target.method,
      headers: {
        Accept: "application/json",
        "Accept-Language": locale,
        ...("payload" in target ? { "Content-Type": "application/json" } : {}),
        ...SERVER_HEADERS,
        ...(client ? { "X-Visitor-Ip": client } : {}),
      },
      body: "payload" in target ? JSON.stringify(target.payload ?? {}) : undefined,
      cache: "no-store",
    });

    return new Response(await response.text(), { status: response.status, headers: { "Content-Type": "application/json" } });
  } catch {
    return Response.json({ message: "" }, { status: 502 });
  }
}

