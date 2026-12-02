"use client";

import { useTranslations } from "next-intl";
import { AuthNotice } from "@/components/auth-notice";
import { LinkSkeleton, SetPasswordForm } from "@/components/set-password-form";
import { useLinkSecrets } from "@/hooks/use-link-secrets";

/** Sets the new password. Every other session of the account ends, and the person is signed in here. */
export function ResetPasswordForm() {
  const t = useTranslations("auth");
  const secrets = useLinkSecrets();

  if (secrets === null) return <LinkSkeleton />;
  const { token, email } = secrets;

  if (!token || !email) {
    return (
      <AuthNotice title={t("badLink")} action={{ label: t("newLink"), href: "/forgot-password" }}>
        <p>{t("badLinkText")}</p>
      </AuthNotice>
    );
  }

  return (
    <SetPasswordForm
      endpoint="/api/auth/reset-password"
      token={token}
      email={email}
      title={t("newPasswordTitle")}
      text={t("forEmail", { email })}
      submit={t("changePassword")}
      linkHelp={
        <a href="/forgot-password" className="font-medium underline underline-offset-4">
          {t("newLink")}
        </a>
      }
    />
  );
}
