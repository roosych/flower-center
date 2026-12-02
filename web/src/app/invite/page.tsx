import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/auth-shell";
import { InviteForm } from "./invite-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth"))("inviteTitle") };
}

/** Where the link in the invitation email lands: `#token=…&email=…` (InvitationNotification on the API). */
export default function Page() {
  return (
    <AuthShell>
      <InviteForm />
    </AuthShell>
  );
}
