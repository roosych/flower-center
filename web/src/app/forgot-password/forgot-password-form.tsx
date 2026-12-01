"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { AuthNotice } from "@/components/auth-notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, api } from "@/lib/api/client";

/** Asks for the account's email and mails a reset link. The answer is the same for any address. */
export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const email = String(new FormData(event.currentTarget).get("email") ?? "");

    try {
      await api("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
      setSentTo(email);
    } catch (caught) {
      setError(caught instanceof ApiError ? (caught.errors.email?.[0] ?? caught.message) : t("tryAgain"));
    }
    setPending(false);
  }

  if (sentTo) {
    return (
      <AuthNotice title={t("checkEmail")} action={{ label: t("backToSignIn"), href: "/login" }}>
        <p>{t.rich("resetSent", { email: sentTo, b: (chunks) => <span className="font-medium text-foreground">{chunks}</span> })}</p>
      </AuthNotice>
    );
  }

  return (
    <form onSubmit={onSubmit} className="w-full space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">{t("resetTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("resetText")}</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">{t("email")}</Label>
        <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="space-y-3">
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? t("sending") : t("sendLink")}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          <a href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
            {t("backToSignIn")}
          </a>
        </p>
      </div>
    </form>
  );
}
