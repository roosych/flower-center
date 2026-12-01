"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PencilIcon, PlusIcon, SearchXIcon, ShieldCheckIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  ClickableRow, EmptyRow, ListFrame, ListPagination, ListTable, ListToolbar, RowActions, SkeletonRows, SortableHead, type RowAction,
} from "@/components/data-list";
import { DeleteDialog } from "@/components/delete-dialog";
import { PageHeader } from "@/components/page-header";
import { RequirePermission } from "@/components/require-permission";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCan } from "@/hooks/use-can";
import { listQuery, useListParams } from "@/hooks/use-list-params";
import { useSearchBox } from "@/hooks/use-search-box";
import { api, type Paginated } from "@/lib/api/client";
import type { Role } from "@/lib/api/types";
import { dateTime } from "@/lib/format";
import { RoleDialog, usePermissionGroups } from "./role-dialog";

export function RolesScreen() {
  return (
    <RequirePermission permission="roles.view">
      <Roles />
    </RequirePermission>
  );
}

const DEFAULTS = { search: "", sort: "name" };

/** Roles the owner builds from permissions and gives to staff. */
function Roles() {
  const t = useTranslations("roles");
  const tc = useTranslations("common");
  const can = useCan();
  const { values, page, set, setPage, reset, filtered } = useListParams(DEFAULTS);
  const [search, setSearch] = useSearchBox(values.search, (value) => set({ search: value }));
  const [editing, setEditing] = useState<Role | "new" | null>(null);
  const [removing, setRemoving] = useState<Role | null>(null);
  const groups = usePermissionGroups();
  const total = groups.data?.reduce((sum, group) => sum + group.permissions.length, 0);

  const query = listQuery({ search: values.search }, { sort: values.sort, page });
  const { data, isLoading } = useQuery({
    queryKey: ["roles", "list", query],
    queryFn: () => api<Paginated<Role>>(`/roles?${query}`),
    placeholderData: keepPreviousData,
  });

  const actionsFor = (role: Role): RowAction[] => [
    ...(can("roles.update") ? [{ label: tc("edit"), icon: PencilIcon, onSelect: () => setEditing(role) }] : []),
    ...(can("roles.delete") ? [{ label: tc("delete"), icon: Trash2Icon, onSelect: () => setRemoving(role), destructive: true }] : []),
  ];
  const columns = 5;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          can("roles.create") && (
            <Button onClick={() => setEditing("new")}>
              <PlusIcon data-icon="inline-start" />
              {t("add")}
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-3">
        <ListToolbar search={search} onSearch={setSearch} placeholder={t("searchPlaceholder")} count={data && t("count", { count: data.meta.total })}>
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
                <TableHead>{t("permissions")}</TableHead>
                <SortableHead field="users_count" sort={values.sort} onSort={(sort) => set({ sort })}>
                  {t("users")}
                </SortableHead>
                <SortableHead field="created_at" sort={values.sort} onSort={(sort) => set({ sort })}>
                  {t("createdAt")}
                </SortableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <SkeletonRows columns={columns} />}
              {data?.data.map((role) => {
                const actions = actionsFor(role);

                return (
                  <ClickableRow key={role.id} onOpen={can("roles.update") ? () => setEditing(role) : undefined}>
                    <TableCell className="whitespace-normal">
                      <span className="flex flex-col">
                        <span className="font-medium">{role.name}</span>
                        {role.description && <span className="type-meta">{role.description}</span>}
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {total ? t("permissionsOf", { count: role.permissions?.length ?? 0, total }) : (role.permissions?.length ?? 0)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {role.users_count && can("users.view") ? (
                        <Link href={`/users?role=${role.id}`} className="underline-offset-4 hover:underline">
                          {t("usersCount", { count: role.users_count })}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">{t("usersCount", { count: role.users_count ?? 0 })}</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{dateTime(role.created_at)}</TableCell>
                    <TableCell>{actions.length > 0 && <RowActions label={t("actionsFor", { name: role.name })} actions={actions} />}</TableCell>
                  </ClickableRow>
                );
              })}
              {data && data.data.length === 0 && (
                <EmptyRow
                  columns={columns}
                  icon={filtered ? SearchXIcon : ShieldCheckIcon}
                  title={filtered ? tc("noMatch") : t("empty")}
                  description={filtered ? tc("noMatchText") : t("emptyText")}
                  action={
                    !filtered && can("roles.create") && (
                      <Button onClick={() => setEditing("new")}>
                        <PlusIcon data-icon="inline-start" />
                        {t("add")}
                      </Button>
                    )
                  }
                />
              )}
            </TableBody>
          </ListTable>
          {data && <ListPagination meta={data.meta} onPage={setPage} noun={t("noun")} />}
        </ListFrame>
      </div>

      {editing && <RoleDialog role={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <DeleteDialog
        target={removing && `/roles/${removing.id}`}
        onClose={() => setRemoving(null)}
        title={t("deleteTitle", { name: removing?.name ?? "" })}
        description={removing?.users_count ? t("deleteBlocked", { count: removing.users_count }) : t("deleteText")}
        invalidate={[["roles"], ["users"]]}
        success={t("deletedToast", { name: removing?.name ?? "" })}
      />
    </div>
  );
}
