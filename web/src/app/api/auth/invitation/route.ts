import { signInThrough } from "@/lib/api/session";

/** Accepts an invitation: the new staff member's own password, and they are signed in. */
export function POST(request: Request) {
    return signInThrough(request, "auth/invitation", ["email", "token", "password", "password_confirmation"]);
}
