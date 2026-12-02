"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { type FieldErrors, TextField } from "@/components/form-fields";
import { LocaleSwitch } from "@/components/locale-switch";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * A password the person sets themselves by an emailed link (invitation or reset): twice, then straight into the
 * panel — the route behind `endpoint` keeps the session in the httpOnly cookie.
 */
export function SetPasswordForm({
  endpoint,
  token,
  email,
  title,
  text,
  submit,
  linkHelp,
}: {
  endpoint: "/api/auth/invitation" | "/api/auth/reset-password";
  token: string;
  email: string;
  title: string;
  text: React.ReactNode;
  submit: string;
  /** Next to an error about the link itself: where to get a new one. */
  linkHelp?: React.ReactNode;
}) {
  const t = useTranslations("auth");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ password: "", password_confirmation: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, setPending] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setErrors({});

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ ...form, token, email }),
    }).catch(() => null);

    if (!response?.ok) {
      const payload = await response?.json().catch(() => ({}));
      setErrors(payload?.errors && Object.keys(payload.errors).length > 0 ? payload.errors : { email: [payload?.message ?? t("tryAgain")] });
      setPending(false);
      return;
    }

    // Whatever the previous person left in the cache must not leak into this session.
    queryClient.clear();
    router.replace("/");
    router.refresh();
  }

  const linkProblem = errors.email ?? errors.token;

  return (
    <form onSubmit={onSubmit} className="w-full space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{text}</p>
        </div>
        <LocaleSwitch />
      </div>
      <div className="space-y-4">
        {/* Lets a password manager file the new password under the right account. */}
        <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
        <TextField label={t("newPassword")} name="password" type="password" value={form.password} onChange={set("password")} errors={errors} hint={t("passwordHint")} autoComplete="new-password" minLength={8} required autoFocus />
        <TextField label={t("repeatPassword")} name="password_confirmation" type="password" value={form.password_confirmation} onChange={set("password_confirmation")} errors={errors} autoComplete="new-password" required />
        {linkProblem && (
          <p role="alert" className="text-sm text-destructive">
            {linkProblem[0]} {linkHelp}
          </p>
        )}
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? t("signingIn") : submit}
      </Button>
    </form>
  );
}

/** While the link is read and checked. */
export function LinkSkeleton() {
  return (
    <div className="w-full space-y-4">
      <Skeleton className="h-7 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
    </div>
  );
}
