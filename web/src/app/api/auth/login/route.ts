import { signInThrough } from "@/lib/api/session";

/** Signs in with email and password. */
export function POST(request: Request) {
    return signInThrough(request, "auth/login", ["email", "password"]);
}
