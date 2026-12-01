"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileTextIcon, ListChecksIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { FormDialog, FormSection } from "@/components/form-dialog";
import { type FieldErrors, TextField, orNull } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { useCan } from "@/hooks/use-can";
import { useCurrentUser } from "@/hooks/use-current-user";
import { ApiError, api } from "@/lib/api/client";
import type { Permission, PermissionGroup, Role } from "@/lib/api/types";
import { cn } from "@/lib/utils";

/** Every permission there is, grouped by module, with labels in the panel's language. */
export function usePermissionGroups() {
  return useQuery({
    queryKey: ["permissions"],
    queryFn: async () => (await api<{ data: PermissionGroup[] }>("/permissions")).data,
    staleTime: 5 * 60_000,
  });
}

/** Creates or changes a role: its name and the permissions it gives, ticked per module. */
export function RoleDialog({ role, onClose }: { role: Role | null; onClose: () => void }) {
  const t = useTranslations("roles");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const groups = usePermissionGroups();
  const [form, setForm] = useState({ name: role?.name ?? "", description: role?.description ?? "" });
  const [picked, setPicked] = useState<Set<Permission>>(new Set(role?.permissions ?? []));
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  // Only what the person has can be given (the API holds to it too); taking away is always allowed.
  const can = useCan();
  const toggle = (names: Permission[], on: boolean) =>
    setPicked((current) => {
      const next = new Set(current);
      names.forEach((name) => (on ? can(name) && next.add(name) : next.delete(name)));
      return next;
    });

  const save = useMutation({
    mutationFn: () => {
      const body = JSON.stringify({ name: form.name, description: orNull(form.description), permissions: [...picked] });

      return role ? api(`/roles/${role.id}`, { method: "PATCH", body }) : api("/roles", { method: "POST", body });
    },
    onSuccess: () => {
      toast.success(role ? t("saved", { name: form.name }) : t("created", { name: form.name }));
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      queryClient.invalidateQueries({ queryKey: ["users"] });
      // The person may hold this role: their menus follow the new permissions.
      queryClient.invalidateQueries({ queryKey: ["me"] });
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length > 0) setErrors(error.errors);
      else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
    },
  });

  const all = groups.data?.flatMap((group) => group.permissions.map((permission) => permission.name)) ?? [];
  const givable = all.filter(can);

  return (
    <FormDialog
      open
      onClose={onClose}
      title={role ? t("editTitle", { name: role.name }) : t("addTitle")}
      description={role ? t("editText") : t("addText")}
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
            {save.isPending ? tc("saving") : role ? tc("save") : t("add")}
          </Button>
        </>
      }
    >
      <FormSection title={t("about")} icon={FileTextIcon}>
        <TextField label={t("name")} name="name" value={form.name} onChange={set("name")} errors={errors} required autoFocus placeholder={t("namePlaceholder")} />
        <TextField label={t("roleDescription")} name="description" value={form.description} onChange={set("description")} errors={errors} placeholder={t("descriptionPlaceholder")} />
      </FormSection>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <ListChecksIcon className="size-4" />
            </span>
            <div className="flex flex-col gap-0.5">
              <h3 className="type-section-title">{t("permissions")}</h3>
              <p className="text-sm text-muted-foreground">{t("permissionsHint", { count: picked.size, total: all.length })}</p>
            </div>
          </div>
          {givable.length > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={() => toggle(givable, givable.some((name) => !picked.has(name)))}>
              {givable.some((name) => !picked.has(name)) ? t("pickAll") : t("pickNone")}
            </Button>
          )}
        </div>
        {givable.length < all.length && <p className="text-sm text-muted-foreground">{t("notYoursHint")}</p>}
        {(errors.permissions ?? errors["permissions.0"]) && (
          <p className="text-sm text-destructive">{(errors.permissions ?? errors["permissions.0"])[0]}</p>
        )}
        {groups.isLoading && <Skeleton className="h-40 w-full" />}
        <div className="grid items-start gap-3 sm:grid-cols-2">
          {groups.data?.map((group) => {
            const names = group.permissions.map((permission) => permission.name);
            const count = names.filter((name) => picked.has(name)).length;

            return (
              <fieldset key={group.group} className="flex flex-col gap-1 rounded-xl border p-3">
                <legend className="sr-only">{group.label}</legend>
                <label className="flex cursor-pointer items-center gap-3 pb-1 font-medium">
                  <Checkbox
                    checked={count === names.length}
                    indeterminate={count > 0 && count < names.length}
                    disabled={!names.some(can)}
                    onCheckedChange={(on) => toggle(names, on)}
                  />
                  <span className="flex-1">{group.label}</span>
                  <span className="type-meta tabular-nums">
                    {count}/{names.length}
                  </span>
                </label>
                {group.permissions.map((permission) => (
                  <label
                    key={permission.name}
                    className={cn("flex cursor-pointer items-center gap-3 rounded-md py-1 pl-7 text-sm hover:bg-muted/50", !can(permission.name) && "cursor-not-allowed opacity-50")}
                  >
                    <Checkbox checked={picked.has(permission.name)} disabled={!can(permission.name) && !picked.has(permission.name)} onCheckedChange={(on) => toggle([permission.name], on)} />
                    {permission.label}
                  </label>
                ))}
              </fieldset>
            );
          })}
        </div>
        <RoleSelfWarning role={role} picked={picked} />
      </section>
    </FormDialog>
  );
}

/** Taking "manage roles" away from a role you hold can lock you out of this screen. */
function RoleSelfWarning({ role, picked }: { role: Role | null; picked: Set<Permission> }) {
  const t = useTranslations("roles");
  const { data: me } = useCurrentUser();
  const holdsIt = !!role && !me?.is_super_admin && me?.roles?.some((own) => own.id === role.id);
  if (!holdsIt || picked.has("roles.update")) return null;

  return <p className="rounded-lg bg-status-warning-muted p-3 text-sm text-status-warning-foreground">{t("selfWarning")}</p>;
}
