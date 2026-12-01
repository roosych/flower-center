import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/auth-shell";
import { ResetPasswordForm } from "./reset-password-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth"))("newPasswordTitle") };
}

/** Where the link in the reset email lands: `?token=…&email=…` (ResetPasswordNotification on the API). */
export default async function Page({ searchParams }: PageProps<"/reset-password">) {
  const { token, email } = await searchParams;

  return (
    <AuthShell>
      <ResetPasswordForm token={typeof token === "string" ? token : ""} email={typeof email === "string" ? email : ""} />
    </AuthShell>
  );
}
