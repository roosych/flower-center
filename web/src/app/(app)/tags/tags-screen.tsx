"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { EyeOffIcon, HouseIcon, PencilIcon, PlusIcon, TagsIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ListEmpty, ListFrame, RowActions } from "@/components/data-list";
import { DeleteDialog } from "@/components/delete-dialog";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { ShowcaseThumb } from "@/components/showcase-form";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/hooks/use-can";
import { useListParams } from "@/hooks/use-list-params";
import { ApiError, api } from "@/lib/api/client";
import type { Tag, TagType } from "@/lib/api/types";
import { type ContentLocale, pick } from "@/lib/translations";
import { TAGS_KEY, TAG_SECTION, TAG_TYPES, useTags } from "./use-tags";

export function TagsScreen() {
  return (
    <RequirePermission permission="tags.view">
      <TagList />
    </RequirePermission>
  );
}

/**
 * Occasions and recipient collections: two lists on tabs, each in the storefront menu's order
 * (dragged by the handle, saved at once).
 */
function TagList() {
  const t = useTranslations("tags");
  const ts = useTranslations("showcase");
  const tc = useTranslations("common");
  const can = useCan();
  const router = useRouter();
  const queryClient = useQueryClient();
  const locale = useLocale() as ContentLocale;
  const { values, set } = useListParams({ type: "occasion", sort: "" });
  const type = (TAG_TYPES as readonly string[]).includes(values.type) ? (values.type as TagType) : "occasion";
  const { data } = useTags();
  const [deleting, setDeleting] = useState<Tag | null>(null);
  const sortable = can("tags.update");

  const reorder = useMutation({
    mutationFn: (ids: number[]) => api("/tags/reorder", { method: "POST", body: JSON.stringify({ type, ids }) }),
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
      queryClient.invalidateQueries({ queryKey: TAGS_KEY });
    },
  });

  if (!data) return <PageSkeleton />;
  const list = data.filter((tag) => tag.type === type);
  const move = (order: (number | string)[]) => {
    const ids = order.map(Number);
    const position = new Map(ids.map((id, index) => [id, index + 1]));
    queryClient.setQueryData<Tag[]>(TAGS_KEY, (all) =>
      all?.map((tag) => (position.has(tag.id) ? { ...tag, position: position.get(tag.id)! } : tag)).sort((a, b) => a.type.localeCompare(b.type) || a.position - b.position),
    );
    reorder.mutate(ids);
  };
  const add = (
    <Button nativeButton={false} render={<Link href={`/tags/new?type=${type}`} />}>
      <PlusIcon /> {t(`add.${type}`)}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} actions={can("tags.create") && add} />

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs value={type} onValueChange={(next) => set({ type: String(next) })}>
            <TabsList>
              {TAG_TYPES.map((kind) => (
                <TabsTrigger key={kind} value={kind}>
                  {t(`types.${kind}`)}
                  <span className="type-meta tabular-nums">{data.filter((tag) => tag.type === kind).length}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <p className="type-meta">{t(`typeHint.${type}`)}</p>
        </div>

        <ListFrame>
          {list.length === 0 ? (
            <ListEmpty icon={TagsIcon} title={t(`empty.${type}`)} description={t(`emptyText.${type}`)} action={can("tags.create") && add} />
          ) : (
            <SortableList ids={list.map((tag) => tag.id)} sortable={sortable} onMove={move}>
              {list.map((tag) => (
                <SortableRow key={tag.id} id={tag.id} sortable={sortable}>
                  {(handle) => (
                    <div className="flex items-center gap-3 px-3 py-2.5">
                      {handle}
                      <button type="button" onClick={() => router.push(`/tags/${tag.id}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <ShowcaseThumb page={tag} />
                        <span className="flex min-w-0 flex-col">
                          <span className={tag.is_active ? "truncate font-medium" : "truncate font-medium text-muted-foreground"}>{pick(tag.name, locale)}</span>
                          <span className="type-meta truncate">
                            /{locale}/{TAG_SECTION[tag.type]}/{tag.slug[locale]}
                          </span>
                        </span>
                      </button>
                      <span className="hidden items-center gap-1.5 sm:flex">
                        {!tag.is_active && (
                          <Badge variant="neutral">
                            <EyeOffIcon /> {ts("hidden")}
                          </Badge>
                        )}
                        {tag.show_on_home && (
                          <Badge variant="info">
                            <HouseIcon /> {ts("onHome")}
                          </Badge>
                        )}
                      </span>
                      <RowActions
                        actions={[
                          { label: tc("edit"), icon: PencilIcon, onSelect: () => router.push(`/tags/${tag.id}`) },
                          ...(can("tags.delete") ? [{ label: tc("delete"), icon: Trash2Icon, onSelect: () => setDeleting(tag), destructive: true }] : []),
                        ]}
                      />
                    </div>
                  )}
                </SortableRow>
              ))}
            </SortableList>
          )}
        </ListFrame>
        {sortable && list.length > 1 && <p className="type-meta">{t("dragHint")}</p>}
      </div>

      <DeleteDialog
        target={deleting && `/tags/${deleting.id}`}
        onClose={() => setDeleting(null)}
        title={t("deleteTitle", { name: deleting ? pick(deleting.name, locale) : "" })}
        description={t("deleteText")}
        invalidate={[[...TAGS_KEY]]}
        success={t("deleted")}
      />
    </div>
  );
}
