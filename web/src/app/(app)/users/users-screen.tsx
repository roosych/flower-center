"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CopyIcon, KeyRoundIcon, MailIcon, PencilIcon, RotateCcwIcon, SearchXIcon, Trash2Icon, UserCheckIcon, UserPlusIcon, UsersIcon, UserXIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import {
  ClickableRow, EmptyRow, ListFrame, ListPagination, ListTable, ListToolbar, PersonAvatar, RowActions, SkeletonRows, SortableHead,
  type RowAction,
} from "@/components/data-list";
import { DeleteDialog } from "@/components/delete-dialog";
import { FilterSelect } from "@/components/filter-select";
import { PageHeader } from "@/components/page-header";
import { RequirePermission } from "@/components/require-permission";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCan } from "@/hooks/use-can";
import { useCurrentUser } from "@/hooks/use-current-user";
import { listQuery, useListParams } from "@/hooks/use-list-params";
import { useRoleOptions } from "@/hooks/use-role-options";
import { useSearchBox } from "@/hooks/use-search-box";
import { ApiError, api, type Paginated } from "@/lib/api/client";
import type { User } from "@/lib/api/types";
import { dateTime, relative } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { InvitationBadge, useUserAccess } from "./user-access";
import { UserDialog } from "./user-dialog";

export function UsersScreen() {
  return (
    <RequirePermission permission="users.view">
      <Users />
    </RequirePermission>
  );
}

const DEFAULTS = { search: "", role: "all", status: "all", access: "all", trashed: "", sort: "name" };

/** The staff who sign in to the panel: who they are, their roles, whether they may sign in. */
function Users() {
  const t = useTranslations("users");
  const tc = useTranslations("common");
  const can = useCan();
  const queryClient = useQueryClient();
  const { data: me } = useCurrentUser();
  const { values, page, set, setPage, reset, filtered } = useListParams(DEFAULTS);
  const [search, setSearch] = useSearchBox(values.search, (value) => set({ search: value }));
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [removing, setRemoving] = useState<User | null>(null);
  const roles = useRoleOptions();
  const access = useUserAccess();

  const query = listQuery(
    {
      search: values.search,
      role: values.role,
      is_active: values.status === "active" ? "1" : values.status === "inactive" ? "0" : "",
      invited: values.status === "invited" ? "1" : "",
      is_super_admin: values.access === "all" ? "" : "1",
      trashed: values.trashed,
    },
    { sort: values.sort, page },
  );
  const { data, isLoading } = useQuery({
    queryKey: ["users", query],
    queryFn: () => api<Paginated<User>>(`/users?${query}`),
    placeholderData: keepPreviousData,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["users"] });
  const failed = (error: Error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
  const toggle = useMutation({
    mutationFn: (user: User) => api(`/users/${user.id}`, { method: "PATCH", body: JSON.stringify({ is_active: !user.is_active }) }),
    onSuccess: (_, user) => {
      toast.success(user.is_active ? t("deactivated", { name: user.name }) : t("activated", { name: user.name }));
      refresh();
    },
    onError: failed,
  });
  const restore = useMutation({
    mutationFn: (user: User) => api(`/users/${user.id}/restore`, { method: "POST" }),
    onSuccess: (_, user) => {
      toast.success(t("restored", { name: user.name }));
      refresh();
    },
    onError: failed,
  });

  const actionsFor = (user: User): RowAction[] => {
    if (user.deleted_at) {
      return can("users.delete") ? [{ label: t("restore"), icon: RotateCcwIcon, onSelect: () => restore.mutate(user) }] : [];
    }
    const isMe = user.id === me?.id;
    const actions: RowAction[] = [];
    // Someone with full access is changed only by someone with full access (the API refuses others too).
    if (user.is_super_admin && !me?.is_super_admin) return actions;
    if (can("users.update")) {
      actions.push({ label: tc("edit"), icon: PencilIcon, onSelect: () => setEditing(user) });
      if (user.is_active && user.invitation) {
        actions.push(
          { label: t("resendInvite"), icon: MailIcon, onSelect: () => access.resend.mutate(user) },
          { label: t("copyInvite"), icon: CopyIcon, onSelect: () => access.copy.mutate(user) },
        );
      } else if (user.is_active) {
        actions.push({ label: t("sendReset"), icon: KeyRoundIcon, onSelect: () => access.reset.mutate(user) });
      }
      if (!isMe) {
        actions.push(
          user.is_active
            ? { label: t("deactivate"), icon: UserXIcon, onSelect: () => toggle.mutate(user) }
            : { label: t("activate"), icon: UserCheckIcon, onSelect: () => toggle.mutate(user) },
        );
      }
    }
    if (can("users.delete") && !isMe) {
      actions.push({ label: tc("delete"), icon: Trash2Icon, onSelect: () => setRemoving(user), destructive: true });
    }

    return actions;
  };

  const columns = 7;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          can("users.create") && (
            <Button onClick={() => setEditing("new")}>
              <UserPlusIcon data-icon="inline-start" />
              {t("add")}
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-3">
        <ListToolbar
          search={search}
          onSearch={setSearch}
          placeholder={t("searchPlaceholder")}
          count={data && t("count", { count: data.meta.total })}
        >
          {roles.data && (
            <FilterSelect
              label={t("role")}
              value={values.role}
              onChange={(role) => set({ role })}
              options={[{ value: "all", label: t("anyRole") }, ...roles.data.map((role) => ({ value: String(role.id), label: role.name }))]}
            />
          )}
          <FilterSelect
            label={t("status")}
            value={values.status}
            onChange={(status) => set({ status })}
            className="w-40"
            options={[
              { value: "all", label: t("anyStatus") },
              { value: "active", label: t("active") },
              { value: "inactive", label: t("inactive") },
              { value: "invited", label: t("invitedOnly") },
            ]}
          />
          <FilterSelect
            label={t("access")}
            value={values.access}
            onChange={(access) => set({ access })}
            className="w-48"
            options={[
              { value: "all", label: t("anyAccess") },
              { value: "super", label: t("superAdmins") },
            ]}
          />
          <FilterSelect
            label={t("deleted")}
            value={values.trashed || "none"}
            onChange={(trashed) => set({ trashed: trashed === "none" ? "" : trashed })}
            className="w-44"
            options={[
              { value: "none", label: t("withoutDeleted") },
              { value: "with", label: t("withDeleted") },
              { value: "only", label: t("onlyDeleted") },
            ]}
          />
          {filtered && (
            <Button variant="ghost" onClick={reset}>
              {tc("resetFilters")}
            </Button>
          )}
        </ListToolbar>

        <ListFrame>
          <ListTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <SortableHead field="name" sort={values.sort} onSort={(sort) => set({ sort })}>
                  {t("name")}
                </SortableHead>
                <SortableHead field="email" sort={values.sort} onSort={(sort) => set({ sort })}>
                  {t("email")}
                </SortableHead>
                <TableHead>{t("roles")}</TableHead>
                <TableHead>{t("status")}</TableHead>
                <SortableHead field="last_login_at" sort={values.sort} onSort={(sort) => set({ sort })}>
                  {t("lastLogin")}
                </SortableHead>
                <SortableHead field="created_at" sort={values.sort} onSort={(sort) => set({ sort })}>
                  {t("createdAt")}
                </SortableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <SkeletonRows columns={columns} />}
              {data?.data.map((user) => {
                const actions = actionsFor(user);
                const editable = can("users.update") && !user.deleted_at && (!user.is_super_admin || !!me?.is_super_admin);

                return (
                  <ClickableRow key={user.id} onOpen={editable ? () => setEditing(user) : undefined}>
                    <TableCell>
                      <span className={cn("flex items-center gap-3", (!user.is_active || user.deleted_at) && "opacity-60")}>
                        <PersonAvatar name={user.name} />
                        <span className="flex min-w-0 flex-col">
                          <span className="flex items-center gap-2 font-medium">
                            {user.name}
                            {user.id === me?.id && <span className="type-meta font-normal">{t("you")}</span>}
                          </span>
                          {user.phone && <span className="type-meta tabular-nums">{formatPhone(user.phone)}</span>}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{user.email}</TableCell>
                    <TableCell>
                      <span className="flex flex-wrap gap-1">
                        {user.is_super_admin && <Badge variant="live">{t("superAdmin")}</Badge>}
                        {user.roles?.map((role) => (
                          <Badge key={role.id} variant="secondary">
                            {role.name}
                          </Badge>
                        ))}
                        {!user.is_super_admin && user.roles?.length === 0 && <span className="type-meta">{t("noRoles")}</span>}
                      </span>
                    </TableCell>
                    <TableCell>
                      {user.deleted_at ? (
                        <Badge variant="danger">{t("deletedBadge")}</Badge>
                      ) : user.is_active && user.invitation ? (
                        <InvitationBadge user={user} />
                      ) : user.is_active ? (
                        <Badge variant="success">{t("active")}</Badge>
                      ) : (
                        <Badge variant="warning">{t("inactive")}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground" title={user.last_login_at ? dateTime(user.last_login_at) : undefined}>
                      {user.last_login_at ? relative(user.last_login_at) : t("never")}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{dateTime(user.created_at)}</TableCell>
                    <TableCell>{actions.length > 0 && <RowActions label={t("actionsFor", { name: user.name })} actions={actions} />}</TableCell>
                  </ClickableRow>
                );
              })}
              {data && data.data.length === 0 && (
                <EmptyRow
                  columns={columns}
                  icon={filtered ? SearchXIcon : UsersIcon}
                  title={filtered ? tc("noMatch") : t("empty")}
                  description={filtered ? tc("noMatchText") : undefined}
                />
              )}
            </TableBody>
          </ListTable>
          {data && <ListPagination meta={data.meta} onPage={setPage} noun={t("noun")} />}
        </ListFrame>
      </div>

      {editing && <UserDialog user={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <DeleteDialog
        target={removing && `/users/${removing.id}`}
        onClose={() => setRemoving(null)}
        title={t("deleteTitle", { name: removing?.name ?? "" })}
        description={t("deleteText")}
        invalidate={[["users"], ["roles"]]}
        success={t("deletedToast", { name: removing?.name ?? "" })}
      />
    </div>
  );
}
