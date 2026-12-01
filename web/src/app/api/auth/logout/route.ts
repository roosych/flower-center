import { NextRequest, NextResponse } from "next/server";
import { API_URL, TOKEN_COOKIE, fromThisPanel } from "@/lib/api/config";

export async function POST(request: NextRequest) {
    if (!fromThisPanel(request))
        return NextResponse.json({ message: "Forbidden." }, { status: 403 });
    const token = request.cookies.get(TOKEN_COOKIE)?.value;

    if (token) {
        await fetch(`${API_URL}/api/v1/admin/auth/logout`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json",
            },
            cache: "no-store",
        }).catch(() => undefined);
    }

    const response = new NextResponse(null, { status: 204 });
    response.cookies.delete(TOKEN_COOKIE);

    return response;
}
