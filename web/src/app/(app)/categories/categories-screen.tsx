"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { EyeOffIcon, FolderTreeIcon, HouseIcon, PencilIcon, PlusIcon, SearchXIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ListEmpty, ListFrame, ListToolbar, RowActions } from "@/components/data-list";
import { DeleteDialog } from "@/components/delete-dialog";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { ShowcaseThumb } from "@/components/showcase-form";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { Category } from "@/lib/api/types";
import { CategoryIcon } from "@/lib/category-icons";
import { cn } from "@/lib/utils";
import { CATEGORIES_KEY, useCategories, useCategoryName } from "./use-categories";

export function CategoriesScreen() {
  return (
    <RequirePermission permission="categories.view">
      <CategoryTree />
    </RequirePermission>
  );
}

type Node = Category & { children: Category[] };

function buildTree(categories: Category[]): Node[] {
  const top = categories.filter((c) => c.parent_id === null).map((c) => ({ ...c, children: [] as Category[] }));
  const byId = new Map(top.map((node) => [node.id, node]));
  categories.forEach((c) => c.parent_id !== null && byId.get(c.parent_id)?.children.push(c));
  return top;
}

/**
 * The catalog tree: top categories and their subcategories in the storefront's order. Rows are dragged
 * by the handle within their level; the new order is saved at once.
 */
function CategoryTree() {
  const t = useTranslations("categories");
  const tc = useTranslations("common");
  const can = useCan();
  const router = useRouter();
  const queryClient = useQueryClient();
  const name = useCategoryName();
  const { data } = useCategories();
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState<Category | null>(null);

  const tree = useMemo(() => buildTree(data ?? []), [data]);
  const query = search.trim().toLocaleLowerCase();
  const matches = (c: Category) => !query || Object.values(c.name).some((text) => text?.toLocaleLowerCase().includes(query));
  const shown = query
    ? tree.map((node) => ({ ...node, children: node.children.filter(matches) })).filter((node) => matches(node) || node.children.length > 0)
    : tree;
  const sortable = can("categories.update") && !query;

  const reorder = useMutation({
    mutationFn: (body: { parent_id: number | null; ids: number[] }) => api("/categories/reorder", { method: "POST", body: JSON.stringify(body) }),
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
      queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY });
    },
  });

  /** Puts one level in its new order, shows it at once and saves it. */
  function move(parentId: number | null, order: (number | string)[]) {
    if (!data) return;
    const ids = order.map(Number);
    const position = new Map(ids.map((id, index) => [id, index + 1]));
    const next = data.map((c) => (position.has(c.id) ? { ...c, position: position.get(c.id)! } : c));
    const topOrder = new Map(next.filter((c) => c.parent_id === null).map((c) => [c.id, c.position]));
    next.sort((a, b) => {
      const groupA = topOrder.get(a.parent_id ?? a.id)!;
      const groupB = topOrder.get(b.parent_id ?? b.id)!;
      return groupA - groupB || Number(a.parent_id !== null) - Number(b.parent_id !== null) || a.position - b.position;
    });
    queryClient.setQueryData(CATEGORIES_KEY, next);
    reorder.mutate({ parent_id: parentId, ids });
  }

  if (!data) return <PageSkeleton />;
  const subCount = data.filter((c) => c.parent_id !== null).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          can("categories.create") && (
            <Button nativeButton={false} render={<Link href="/categories/new" />}>
              <PlusIcon /> {t("add")}
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-3">
        <ListToolbar search={search} onSearch={setSearch} placeholder={t("search")} count={t("count", { top: tree.length, sub: subCount })} />

        <ListFrame>
          {shown.length === 0 ? (
            <ListEmpty
              icon={query ? SearchXIcon : FolderTreeIcon}
              title={query ? tc("noMatch") : t("empty")}
              description={query ? tc("noMatchText") : t("emptyText")}
              action={
                !query && can("categories.create") && (
                  <Button nativeButton={false} render={<Link href="/categories/new" />}>
                    <PlusIcon /> {t("add")}
                  </Button>
                )
              }
            />
          ) : (
            <SortableList ids={shown.map((n) => n.id)} sortable={sortable} onMove={(ids) => move(null, ids)}>
              {shown.map((node) => (
                <SortableRow key={node.id} id={node.id} sortable={sortable}>
                  {(handle) => (
                    <>
                      <CategoryRow category={node} name={name(node)} handle={handle} onOpen={() => router.push(`/categories/${node.id}`)} onDelete={() => setDeleting(node)} />
                      {node.children.length > 0 && (
                        <div className="border-t bg-muted/20">
                          <SortableList ids={node.children.map((c) => c.id)} sortable={sortable} onMove={(ids) => move(node.id, ids)}>
                            {node.children.map((child) => (
                              <SortableRow key={child.id} id={child.id} sortable={sortable}>
                                {(childHandle) => (
                                  <CategoryRow
                                    category={child}
                                    name={name(child)}
                                    handle={childHandle}
                                    nested
                                    parentHidden={!node.is_active}
                                    onOpen={() => router.push(`/categories/${child.id}`)}
                                    onDelete={() => setDeleting(child)}
                                  />
                                )}
                              </SortableRow>
                            ))}
                          </SortableList>
                        </div>
                      )}
                    </>
                  )}
                </SortableRow>
              ))}
            </SortableList>
          )}
        </ListFrame>
        {sortable && shown.length > 1 && <p className="type-meta">{t("dragHint")}</p>}
      </div>

      <DeleteDialog
        target={deleting && `/categories/${deleting.id}`}
        onClose={() => setDeleting(null)}
        title={t("deleteTitle", { name: deleting ? name(deleting) : "" })}
        description={t("deleteText")}
        invalidate={[[...CATEGORIES_KEY]]}
        success={t("deleted")}
      />
    </div>
  );
}

type Handle = React.ReactNode;

function CategoryRow({
  category,
  name,
  handle,
  nested,
  parentHidden,
  onOpen,
  onDelete,
}: {
  category: Category;
  name: string;
  handle: Handle;
  nested?: boolean;
  parentHidden?: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("categories");
  const ts = useTranslations("showcase");
  const tc = useTranslations("common");
  const can = useCan();
  const router = useRouter();
  const locale = useLocale() as "az" | "ru";
  const thumb = category.image;

  return (
    <div className={cn("flex items-center gap-3 px-3 py-2.5", nested && "pl-10")}>
      {handle}
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <ShowcaseThumb page={category} small={nested} />
        <span className="flex min-w-0 flex-col">
          <span className="flex flex-wrap items-center gap-2">
            <span className={cn("truncate font-medium", !category.is_active && "text-muted-foreground")}>{name}</span>
            {thumb && category.icon && <CategoryIcon name={category.icon} className="size-3.5 text-muted-foreground" />}
          </span>
          <span className="type-meta truncate">/{locale}/catalog/{category.slug[locale]}</span>
        </span>
      </button>
      <span className="hidden flex-wrap items-center justify-end gap-1.5 sm:flex">
        {!category.is_active && (
          <Badge variant="neutral">
            <EyeOffIcon /> {ts("hidden")}
          </Badge>
        )}
        {category.is_active && parentHidden && <Badge variant="neutral">{t("parentHidden")}</Badge>}
        {category.show_on_home && !nested && (
          <Badge variant="info">
            <HouseIcon /> {ts("onHome")}
          </Badge>
        )}
        {!nested && !!category.children_count && <span className="type-meta tabular-nums">{t("subcategories", { count: category.children_count })}</span>}
      </span>
      <RowActions
        actions={[
          { label: can("categories.update") ? tc("edit") : t("open"), icon: PencilIcon, onSelect: onOpen },
          ...(!nested && can("categories.create") ? [{ label: t("addSub"), icon: PlusIcon, onSelect: () => router.push(`/categories/new?parent=${category.id}`) }] : []),
          ...(can("categories.delete") ? [{ label: tc("delete"), icon: Trash2Icon, onSelect: onDelete, destructive: true }] : []),
        ]}
      />
    </div>
  );
}
