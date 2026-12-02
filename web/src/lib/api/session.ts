import { NextResponse } from "next/server";
import { LOCALE_COOKIE, isLocale } from "@/i18n/config";
import { API_URL, TOKEN_COOKIE, fromThisPanel, visitorHeaders } from "@/lib/api/config";

/**
 * Every way into the panel (sign-in, accepted invitation, new password by link): sends the form to the API with the
 * device's name and keeps the token it returns in an httpOnly cookie, out of reach of the page's scripts.
 */
export async function signInThrough(request: Request, path: string, fields: readonly string[]): Promise<NextResponse> {
    if (!fromThisPanel(request)) return NextResponse.json({ message: "Forbidden." }, { status: 403 });
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const upstream = await fetch(`${API_URL}/api/v1/admin/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", ...visitorHeaders(request) },
        body: JSON.stringify({ ...Object.fromEntries(fields.map((field) => [field, body[field]])), device_name: deviceName(request) }),
        cache: "no-store",
    });

    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return NextResponse.json(payload, { status: upstream.status });

    const { token, expires_at: expiresAt, user } = payload.data;
    const response = NextResponse.json({ data: user });
    response.cookies.set(TOKEN_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        expires: expiresAt ? new Date(expiresAt) : undefined,
    });
    // The panel opens in the language the person picked last time, on any device.
    if (isLocale(user?.locale)) {
        response.cookies.set(LOCALE_COOKIE, user.locale, { sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
    }

    return response;
}

/** "Chrome · Windows": how the session reads in the person's list of devices. */
function deviceName(request: Request): string {
    const agent = request.headers.get("user-agent") ?? "";
    const browser = /Edg\//.test(agent)
        ? "Edge"
        : /OPR\//.test(agent)
          ? "Opera"
          : /Firefox\//.test(agent)
            ? "Firefox"
            : /Chrome\//.test(agent)
              ? "Chrome"
              : /Safari\//.test(agent)
                ? "Safari"
                : "Browser";
    const system = /iPhone|iPad/.test(agent)
        ? "iOS"
        : /Android/.test(agent)
          ? "Android"
          : /Windows/.test(agent)
            ? "Windows"
            : /Mac OS X/.test(agent)
              ? "macOS"
              : /Linux/.test(agent)
                ? "Linux"
                : null;

    return system ? `${browser} · ${system}` : browser;
}
