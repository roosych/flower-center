import { LOCALE_COOKIE } from "@/i18n/config";

export const API_URL = process.env.API_URL ?? "http://localhost:8090";
export const TOKEN_COOKIE = "gl_token";

/**
 * What the API needs to know about the visitor behind this server.
 *
 * - Their address: the API counts rate limits per visitor; without it every visitor would look like this server
 *   and share one limit (ten failed logins would lock everyone out).
 * - Their language: the panel's choice (the `gl_locale` cookie) or else the browser's, so errors and emails come
 *   back in it. A signed-in person's saved language still wins on the API side.
 */
export function visitorHeaders(request: Request): Record<string, string> {
    const headers: Record<string, string> = {};
    const client =
        request.headers.get("x-forwarded-for") ??
        request.headers.get("x-real-ip");
    if (client) headers["X-Forwarded-For"] = client;

    const chosen = request.headers
        .get("cookie")
        ?.match(new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([a-z]{2})`))?.[1];
    const language = chosen ?? request.headers.get("accept-language");
    if (language) headers["Accept-Language"] = language;

    return headers;
}

/**
 * The API path for the segments of a proxied URL, or null when a segment could leave the path it is meant for.
 * Segments arrive decoded, so `me%2F..%2Fdrivers` is one segment `me/../drivers`; joined as is, fetch would
 * resolve the dots and reach any address of the API (past an allowlist, or outside /api/v1 altogether).
 */
export function apiPath(segments: string[]): string | null {
    if (
        segments.some(
            (segment) =>
                segment === "." || segment === ".." || /[/\\]/.test(segment),
        )
    ) {
        return null;
    }

    return segments.map(encodeURIComponent).join("/");
}

/**
 * A request that changes something came from the panel's own pages: the browser says so (`Sec-Fetch-Site`), or at
 * least its `Origin` is this host. The token cookie is SameSite=lax, but a site on a sibling subdomain (the
 * storefront, example.az beside admin.example.az) counts as the same site: a script there could otherwise act as the
 * signed-in employee through this proxy.
 */
export function fromThisPanel(request: Request): boolean {
    const site = request.headers.get("sec-fetch-site");
    if (site) return site === "same-origin";
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    try {
        return (
            origin !== null && host !== null && new URL(origin).host === host
        );
    } catch {
        return false;
    }
}
