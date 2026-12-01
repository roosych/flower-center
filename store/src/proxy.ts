import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

/** `/` and addresses without a language go to /az/… or /ru/… (by the cookie, then the browser). */
export default createMiddleware(routing);

export const config = {
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
