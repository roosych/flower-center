import { NextRequest, NextResponse } from "next/server";
import {
    API_URL,
    TOKEN_COOKIE,
    apiPath,
    fromThisPanel,
    visitorHeaders,
} from "@/lib/api/config";

/**
 * Forwards /api/v1/* to the Laravel API, attaching the bearer token from the
 * httpOnly cookie so that the token never reaches browser JavaScript.
 */
async function forward(
    request: NextRequest,
    ctx: RouteContext<"/api/v1/[...path]">,
) {
    const { path } = await ctx.params;
    const target = apiPath(path);
    if (target === null) {
        return NextResponse.json({ message: "Not found." }, { status: 404 });
    }
    const hasBody = !["GET", "HEAD"].includes(request.method);
    if (hasBody && !fromThisPanel(request)) {
        return NextResponse.json({ message: "Forbidden." }, { status: 403 });
    }
    const token = request.cookies.get(TOKEN_COOKIE)?.value;

    const headers: Record<string, string> = {
        Accept: "application/json",
        ...visitorHeaders(request),
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const contentType = request.headers.get("content-type");
    if (contentType) headers["Content-Type"] = contentType;

    const upstream = await fetch(
        `${API_URL}/api/v1/${target}${request.nextUrl.search}`,
        {
            method: request.method,
            headers,
            // Bytes, not text: a photo upload would be corrupted by decoding it as a string.
            body: hasBody ? await request.arrayBuffer() : undefined,
            cache: "no-store",
        },
    );

    const responseHeaders: Record<string, string> = {
        "Content-Type":
            upstream.headers.get("content-type") ?? "application/json",
    };
    const disposition = upstream.headers.get("content-disposition");
    if (disposition) responseHeaders["Content-Disposition"] = disposition;

    const response = new NextResponse(
        upstream.status === 204 ? null : upstream.body,
        {
            status: upstream.status,
            headers: responseHeaders,
        },
    );

    if (upstream.status === 401) response.cookies.delete(TOKEN_COOKIE);

    return response;
}

export {
    forward as GET,
    forward as POST,
    forward as PUT,
    forward as PATCH,
    forward as DELETE,
};
