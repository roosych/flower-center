"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EyeIcon, FileTextIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ListEmpty, ListFrame, RowActions } from "@/components/data-list";
import { DeleteDialog } from "@/components/delete-dialog";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api/client";
import type { SitePage } from "@/lib/api/types";
import { type ContentLocale, pick } from "@/lib/translations";

export const PAGES_KEY = ["pages"] as const;

export function PagesScreen() {
  return (
    <RequirePermission permission="pages.manage">
      <Pages />
    </RequirePermission>
  );
}

/** The site's text pages, in the footer's order. */
function Pages() {
  const t = useTranslations("pages");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const router = useRouter();
  const locale = useLocale() as ContentLocale;
  const [deleting, setDeleting] = useState<SitePage | null>(null);
  const { data } = useQuery({ queryKey: PAGES_KEY, queryFn: async () => (await api<{ data: SitePage[] }>("/pages")).data });

  const reorder = useMutation({
    mutationFn: (ids: number[]) => api("/pages/reorder", { method: "POST", body: JSON.stringify({ ids }) }),
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
      queryClient.invalidateQueries({ queryKey: PAGES_KEY });
    },
  });

  if (!data) return <PageSkeleton />;
  const add = (
    <Button nativeButton={false} render={<Link href="/pages/new" />}>
      <PlusIcon /> {t("add")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} actions={add} />
      <div className="flex flex-col gap-3">
        <ListFrame>
          {data.length === 0 ? (
            <ListEmpty icon={FileTextIcon} title={t("empty")} description={t("emptyText")} action={add} />
          ) : (
            <SortableList
              ids={data.map((p) => p.id)}
              sortable
              onMove={(order) => {
                const ids = order.map(Number);
                queryClient.setQueryData<SitePage[]>(PAGES_KEY, ids.map((id) => data.find((p) => p.id === id)!));
                reorder.mutate(ids);
              }}
            >
              {data.map((page) => (
                <SortableRow key={page.id} id={page.id} sortable>
                  {(handle) => (
                    <div className="flex items-center gap-3 px-3 py-2.5">
                      {handle}
                      <Link href={`/pages/${page.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <FileTextIcon className="size-4" />
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate font-medium">{pick(page.name, locale)}</span>
                          <span className="type-meta truncate">/{locale}/info/{page.slug[locale] ?? page.slug.az}</span>
                        </span>
                      </Link>
                      {!page.is_active && <Badge variant="neutral">{t("draft")}</Badge>}
                      <RowActions
                        actions={[
                          { label: tc("edit"), icon: PencilIcon, onSelect: () => router.push(`/pages/${page.id}`) },
                          ...(page.is_active ? [{ label: t("openOnSite"), icon: EyeIcon, onSelect: () => window.open(page.urls[locale], "_blank", "noopener") }] : []),
                          { label: tc("delete"), icon: Trash2Icon, onSelect: () => setDeleting(page), destructive: true },
                        ]}
                      />
                    </div>
                  )}
                </SortableRow>
              ))}
            </SortableList>
          )}
        </ListFrame>
        {data.length > 1 && <p className="type-meta">{t("dragHint")}</p>}
      </div>

      <DeleteDialog
        target={deleting && `/pages/${deleting.id}`}
        onClose={() => setDeleting(null)}
        title={t("deleteTitle", { name: deleting ? pick(deleting.name, locale) : "" })}
        description={t("deleteText")}
        invalidate={[[...PAGES_KEY]]}
        success={t("deleted")}
      />
    </div>
  );
}
