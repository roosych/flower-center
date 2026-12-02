"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRoundIcon, ShieldCheckIcon, UserRoundIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { FormDialog, FormSection } from "@/components/form-dialog";
import { type FieldErrors, SelectField, TextField, ToggleList, ToggleRow, orNull } from "@/components/form-fields";
import { PhoneField } from "@/components/phone-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useCan } from "@/hooks/use-can";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useRoleOptions } from "@/hooks/use-role-options";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/i18n/config";
import { ApiError, api } from "@/lib/api/client";
import type { Role, User } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { UserAccessPanel } from "./user-access";

/**
 * Adds a staff member (they get an invitation by email) or changes one: contacts, sign-in, roles, and (for a super
 * admin) full access. Passwords are never set here.
 */
export function UserDialog({ user, onClose }: { user: User | null; onClose: () => void }) {
  const t = useTranslations("users");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const { data: me } = useCurrentUser();
  const roles = useRoleOptions();
  const isMe = user?.id === me?.id;
  // Without full access nobody picks their own roles; the API refuses it too.
  const canPickRoles = !!roles.data && (!isMe || !!me?.is_super_admin);
  const [form, setForm] = useState({
    name: user?.name ?? "",
    email: user?.email ?? "",
    phone: user?.phone ?? "",
    telegram_id: user?.telegram_id ? String(user.telegram_id) : "",
    locale: (user?.locale ?? "ru") as Locale,
    is_active: user?.is_active ?? true,
    is_super_admin: user?.is_super_admin ?? false,
    roles: user?.roles?.map((role) => role.id) ?? [],
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = <K extends keyof typeof form>(key: K) => (value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        name: form.name,
        phone: orNull(form.phone),
        telegram_id: orNull(form.telegram_id.trim()),
        locale: form.locale,
        is_active: form.is_active,
      };
      // Only a super admin may hand out or take away full access; the API refuses it from anyone else.
      if (me?.is_super_admin) body.is_super_admin = form.is_super_admin;
      if (canPickRoles) body.roles = form.roles;

      // The email is given once, when adding: the API refuses to change it.
      if (!user) body.email = form.email;

      return user
        ? api(`/users/${user.id}`, { method: "PATCH", body: JSON.stringify(body) })
        : api("/users", { method: "POST", body: JSON.stringify(body) });
    },
    onSuccess: () => {
      toast.success(user ? t("saved", { name: form.name }) : t("created", { name: form.name }));
      queryClient.invalidateQueries({ queryKey: ["users"] });
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      if (isMe) queryClient.invalidateQueries({ queryKey: ["me"] });
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length > 0) setErrors(error.errors);
      else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
    },
  });

  // A role giving more than the person has cannot be given (the API refuses it too); taking it away can.
  const can = useCan();
  const givable = (role: Role) => (role.permissions ?? []).every(can);
  const toggleRole = (id: number, on: boolean) =>
    set("roles")(on ? [...form.roles, id] : form.roles.filter((roleId) => roleId !== id));

  return (
    <FormDialog
      open
      onClose={onClose}
      title={user ? t("editTitle", { name: user.name }) : t("addTitle")}
      description={user ? t("editText") : t("addText")}
      onSubmit={() => {
        setErrors({});
        save.mutate();
      }}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {tc("cancel")}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? tc("saving") : user ? tc("save") : t("add")}
          </Button>
        </>
      }
    >
      <FormSection title={t("person")} icon={UserRoundIcon}>
        <TextField label={t("name")} name="name" value={form.name} onChange={set("name")} errors={errors} required autoFocus className="sm:col-span-2" />
        <TextField
          label={t("email")}
          name="email"
          type="email"
          value={form.email}
          onChange={set("email")}
          errors={errors}
          required={!user}
          disabled={!!user}
          autoComplete="off"
          hint={user ? (user.invitation ? t("emailFixedInvited") : t("emailFixed")) : t("emailOnce")}
        />
        <PhoneField label={t("phone")} name="phone" value={form.phone} onChange={set("phone")} errors={errors} />
        <SelectField
          label={t("locale")}
          name="locale"
          value={form.locale}
          onChange={(value) => set("locale")(value as Locale)}
          options={LOCALES.map((code) => ({ value: code, label: LOCALE_NAMES[code] }))}
          errors={errors}
          hint={t("localeHint")}
        />
        <TextField
          label={t("telegramId")}
          name="telegram_id"
          value={form.telegram_id}
          onChange={(value) => set("telegram_id")(value.replace(/\D/g, ""))}
          errors={errors}
          inputMode="numeric"
          autoComplete="off"
          hint={t("telegramIdHint")}
        />
      </FormSection>

      <FormSection title={t("signIn")} icon={KeyRoundIcon}>
        {/* Nobody sets a password for someone else: a new member is invited by email and sets their own. */}
        {user && <UserAccessPanel user={user} />}
        {!isMe && (
          <ToggleList className="sm:col-span-2">
            <ToggleRow id="is_active" label={t("canSignIn")} description={t("canSignInHint")} checked={form.is_active} onChange={set("is_active")} />
          </ToggleList>
        )}
      </FormSection>

      <FormSection title={t("roles")} description={t("rolesHint")} icon={ShieldCheckIcon}>
        {me?.is_super_admin && (
          <ToggleList className="sm:col-span-2">
            <ToggleRow
              id="is_super_admin"
              label={t("superAdmin")}
              description={t("superAdminHint")}
              checked={form.is_super_admin}
              onChange={set("is_super_admin")}
            />
          </ToggleList>
        )}
        {errors.is_super_admin && <p className="text-sm text-destructive sm:col-span-2">{errors.is_super_admin[0]}</p>}
        {canPickRoles && roles.data ? (
          roles.data.length > 0 ? (
            <div className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
              {roles.data.map((role) => (
                <label
                  key={role.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-data-checked:border-primary/50 has-data-checked:bg-primary/5",
                    !givable(role) && "cursor-not-allowed opacity-60",
                  )}
                >
                  <Checkbox
                    checked={form.roles.includes(role.id)}
                    disabled={!givable(role) && !form.roles.includes(role.id)}
                    onCheckedChange={(on) => toggleRole(role.id, on)}
                    className="mt-0.5"
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{role.name}</span>
                    {role.description && <span className="type-meta">{role.description}</span>}
                    {!givable(role) && <span className="type-meta">{t("roleNotYours")}</span>}
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p className="type-meta sm:col-span-2">{t("noRolesYet")}</p>
          )
        ) : (
          <p className="type-meta sm:col-span-2">
            {user?.roles?.length ? user.roles.map((role) => role.name).join(", ") : t("noRoles")}
          </p>
        )}
        {errors.roles && <p className="text-sm text-destructive sm:col-span-2">{errors.roles[0]}</p>}
      </FormSection>
    </FormDialog>
  );
}
