import { signInThrough } from "@/lib/api/session";

/** A new password by the emailed link, and the person is signed in on this device. */
export function POST(request: Request) {
    return signInThrough(request, "auth/reset-password", ["email", "token", "password", "password_confirmation"]);
}
