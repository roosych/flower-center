import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { TOKEN_COOKIE } from "@/lib/api/config";

/** Pages for people without a session; someone already signed in is sent to the panel instead. */
const GUEST_PAGES = ["/login", "/forgot-password"];

export function proxy(request: NextRequest) {
  const signedIn = request.cookies.has(TOKEN_COOKIE);
  const isGuestPage = GUEST_PAGES.includes(request.nextUrl.pathname);

  if (!signedIn && !isGuestPage) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (signedIn && isGuestPage) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  // `reset-password` and `invite` open from an emailed link, signed in or not.
  matcher: ["/((?!api|reset-password|invite|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|svg|ico)$).*)"],
};
