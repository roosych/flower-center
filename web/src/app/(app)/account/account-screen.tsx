"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRoundIcon, LaptopIcon, MonitorSmartphoneIcon, UserRoundIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { type FieldErrors, SelectField, TextField, orNull } from "@/components/form-fields";
import { PhoneField } from "@/components/phone-field";
import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/hooks/use-current-user";
import { LOCALES, LOCALE_COOKIE, LOCALE_NAMES, type Locale } from "@/i18n/config";
import { ApiError, api } from "@/lib/api/client";
import type { CurrentUser, Session } from "@/lib/api/types";
import { dateTime, relative } from "@/lib/format";
import { useRouter } from "next/navigation";

/** The signed-in person's own page: their details, password and the devices they are signed in on. */
export function AccountScreen() {
  const t = useTranslations("account");
  const { data: me } = useCurrentUser();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        meta={
          me && (
            <span className="flex flex-wrap gap-1">
              {me.is_super_admin && <Badge variant="live">{t("superAdmin")}</Badge>}
              {me.roles?.map((role) => (
                <Badge key={role.id} variant="secondary">
                  {role.name}
                </Badge>
              ))}
            </span>
          )
        }
      />
      {me ? <ProfileForm me={me} /> : <Skeleton className="h-56 w-full" />}
      <PasswordForm email={me?.email} />
      <Sessions />
    </div>
  );
}

function ProfileForm({ me }: { me: CurrentUser }) {
  const t = useTranslations("account");
  const tc = useTranslations("common");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: me.name, phone: me.phone ?? "", locale: me.locale });
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = <K extends keyof typeof form>(key: K) => (value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

  const save = useMutation({
    mutationFn: () => api<{ data: CurrentUser }>("/me", { method: "PATCH", body: JSON.stringify({ ...form, phone: orNull(form.phone) }) }),
    onSuccess: ({ data }) => {
      toast.success(t("saved"));
      queryClient.setQueryData(["me"], data);
      if (data.locale !== me.locale) {
        document.cookie = `${LOCALE_COOKIE}=${data.locale}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
        queryClient.invalidateQueries();
        router.refresh();
      }
    },
    onError: (error) => (error instanceof ApiError && Object.keys(error.errors).length ? setErrors(error.errors) : toast.error(tc("somethingWrong"))),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setErrors({});
        save.mutate();
      }}
    >
      <SettingsSection icon={UserRoundIcon} title={t("profile")} description={t("profileHint")}>
        <TextField label={t("name")} name="name" value={form.name} onChange={set("name")} errors={errors} required className="sm:col-span-2" />
        <TextField label={t("email")} name="email" value={me.email} onChange={() => undefined} disabled hint={t("emailHint")} />
        <PhoneField label={t("phone")} name="phone" value={form.phone} onChange={set("phone")} errors={errors} />
        <SelectField
          label={t("language")}
          name="locale"
          value={form.locale}
          onChange={(value) => set("locale")(value as Locale)}
          options={LOCALES.map((code) => ({ value: code, label: LOCALE_NAMES[code] }))}
          errors={errors}
        />
        <div className="flex items-end justify-end">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? tc("saving") : tc("save")}
          </Button>
        </div>
      </SettingsSection>
    </form>
  );
}

const EMPTY = { current_password: "", password: "", password_confirmation: "" };

function PasswordForm({ email }: { email?: string }) {
  const t = useTranslations("account");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = (key: keyof typeof form) => (value: string) => setForm((c) => ({ ...c, [key]: value }));

  const change = useMutation({
    mutationFn: () => api("/me/password", { method: "PUT", body: JSON.stringify(form) }),
    onSuccess: () => {
      toast.success(t("passwordChanged"), { description: t("passwordChangedHint") });
      setForm(EMPTY);
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
    },
    onError: (error) => (error instanceof ApiError && Object.keys(error.errors).length ? setErrors(error.errors) : toast.error(tc("somethingWrong"))),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setErrors({});
        change.mutate();
      }}
    >
      {/* Tells password managers whose password this is, so they update the right saved login. */}
      <input type="text" name="username" autoComplete="username" value={email ?? ""} readOnly hidden />
      <SettingsSection icon={KeyRoundIcon} title={t("password")} description={t("passwordHint")}>
        <TextField label={t("currentPassword")} name="current_password" type="password" value={form.current_password} onChange={set("current_password")} errors={errors} autoComplete="current-password" required className="sm:col-span-2" />
        <TextField label={t("newPassword")} name="password" type="password" value={form.password} onChange={set("password")} errors={errors} hint={t("newPasswordHint")} autoComplete="new-password" minLength={8} required />
        <TextField label={t("repeatPassword")} name="password_confirmation" type="password" value={form.password_confirmation} onChange={set("password_confirmation")} errors={errors} autoComplete="new-password" required />
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit" disabled={change.isPending}>
            {change.isPending ? tc("saving") : t("changePassword")}
          </Button>
        </div>
      </SettingsSection>
    </form>
  );
}

function Sessions() {
  const t = useTranslations("account");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["sessions"],
    queryFn: async () => (await api<{ data: Session[] }>("/me/sessions")).data,
  });
  const end = useMutation({
    mutationFn: (session: Session) => api(`/me/sessions/${session.id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success(t("sessionEnded"));
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
    },
    onError: () => toast.error(tc("somethingWrong")),
  });

  return (
    <SettingsSection icon={MonitorSmartphoneIcon} title={t("sessions")} description={t("sessionsHint")} className="sm:grid-cols-1">
      {isLoading && <Skeleton className="h-14 w-full" />}
      <ul className="flex flex-col divide-y rounded-xl border">
        {data?.map((session) => (
          <li key={session.id} className="flex items-center gap-3 p-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <LaptopIcon className="size-4" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex items-center gap-2 font-medium">
                {session.device_name}
                {session.is_current && <Badge variant="success">{t("thisDevice")}</Badge>}
              </span>
              <span className="type-meta">
                {t("sessionMeta", { signedIn: dateTime(session.created_at), used: session.last_used_at ? relative(session.last_used_at) : "—" })}
              </span>
            </span>
            {!session.is_current && (
              <Button variant="outline" size="sm" disabled={end.isPending} onClick={() => end.mutate(session)}>
                {t("endSession")}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </SettingsSection>
  );
}
