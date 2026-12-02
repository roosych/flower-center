"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { AuthNotice } from "@/components/auth-notice";
import { LinkSkeleton, SetPasswordForm } from "@/components/set-password-form";
import { useLinkSecrets } from "@/hooks/use-link-secrets";
import { ApiError, api } from "@/lib/api/client";

/**
 * The invited staff member sets their own password and is in the panel at once. The link is checked first, so a
 * spent or expired one says so before anyone types a password.
 */
export function InviteForm() {
  const t = useTranslations("auth");
  const secrets = useLinkSecrets();
  const token = secrets?.token ?? "";
  const email = secrets?.email ?? "";
  const check = useQuery({
    // The token is not part of the key: nothing of it lingers in the query cache.
    queryKey: ["invitation"],
    gcTime: 0,
    queryFn: () => api<{ data: { name: string; email: string } }>("/auth/invitation/check", { method: "POST", body: JSON.stringify({ token, email }) }),
    enabled: !!token && !!email,
    retry: false,
    refetchOnWindowFocus: false,
  });

  if (secrets === null) return <LinkSkeleton />;

  if (!token || !email) {
    return (
      <AuthNotice title={t("badLink")} action={{ label: t("backToSignIn"), href: "/login" }}>
        <p>{t("badInviteText")}</p>
      </AuthNotice>
    );
  }

  if (check.isPending) return <LinkSkeleton />;

  if (check.isError) {
    const message = check.error instanceof ApiError ? (check.error.errors.token?.[0] ?? check.error.message) : t("tryAgain");

    return (
      <AuthNotice title={t("inviteInvalid")} action={{ label: t("backToSignIn"), href: "/login" }}>
        <p>{message}</p>
      </AuthNotice>
    );
  }

  const person = check.data.data;

  return (
    <SetPasswordForm
      endpoint="/api/auth/invitation"
      token={token}
      email={person.email}
      title={t("inviteGreeting", { name: person.name })}
      text={t.rich("inviteText", { email: person.email, b: (chunks) => <span className="font-medium text-foreground">{chunks}</span> })}
      submit={t("inviteSubmit")}
    />
  );
}
