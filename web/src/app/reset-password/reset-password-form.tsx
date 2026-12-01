"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { AuthNotice } from "@/components/auth-notice";
import { type FieldErrors, TextField } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api/client";

/** Sets the new password. Every session of the account ends, and the person signs in with the new one. */
export function ResetPasswordForm({ token, email }: { token: string; email: string }) {
  const t = useTranslations("auth");
  const [form, setForm] = useState({ password: "", password_confirmation: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setErrors({});

    try {
      await api("/auth/reset-password", { method: "POST", body: JSON.stringify({ ...form, token, email }) });
      setDone(true);
    } catch (error) {
      setErrors(error instanceof ApiError && Object.keys(error.errors).length > 0 ? error.errors : { email: [t("tryAgain")] });
    }
    setPending(false);
  }

  if (done) {
    return (
      <AuthNotice title={t("passwordChanged")} action={{ label: t("signIn"), href: "/login" }}>
        <p>{t("passwordChangedText")}</p>
      </AuthNotice>
    );
  }

  if (!token || !email) {
    return (
      <AuthNotice title={t("badLink")} action={{ label: t("newLink"), href: "/forgot-password" }}>
        <p>{t("badLinkText")}</p>
      </AuthNotice>
    );
  }

  const linkProblem = errors.email ?? errors.token;

  return (
    <form onSubmit={onSubmit} className="w-full space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">{t("newPasswordTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("forEmail", { email })}</p>
      </div>
      <div className="space-y-4">
        {/* Lets a password manager file the new password under the right account. */}
        <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
        <TextField label={t("newPassword")} name="password" type="password" value={form.password} onChange={set("password")} errors={errors} hint={t("passwordHint")} autoComplete="new-password" minLength={8} required />
        <TextField label={t("repeatPassword")} name="password_confirmation" type="password" value={form.password_confirmation} onChange={set("password_confirmation")} errors={errors} autoComplete="new-password" required />
        {linkProblem && (
          <p role="alert" className="text-sm text-destructive">
            {linkProblem[0]}{" "}
            <a href="/forgot-password" className="font-medium underline underline-offset-4">
              {t("newLink")}
            </a>
          </p>
        )}
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? t("saving") : t("changePassword")}
      </Button>
    </form>
  );
}
