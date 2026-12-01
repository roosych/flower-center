"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { EyeOffIcon, FilterIcon, PencilIcon, PlusIcon, SlidersHorizontalIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ListEmpty, ListFrame, RowActions } from "@/components/data-list";
import { DeleteDialog } from "@/components/delete-dialog";
import { Hint } from "@/components/hint";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { ProductAttribute } from "@/lib/api/types";
import { type ContentLocale, pick } from "@/lib/translations";
import { ATTRIBUTES_KEY, ATTRIBUTE_TYPES, useAttributes } from "./use-attributes";

export function AttributesScreen() {
  return (
    <RequirePermission permission="attributes.view">
      <AttributeList />
    </RequirePermission>
  );
}

/** Product characteristics in the order of the storefront filters, each with a glimpse of its values. */
function AttributeList() {
  const t = useTranslations("attributes");
  const tc = useTranslations("common");
  const can = useCan();
  const router = useRouter();
  const queryClient = useQueryClient();
  const locale = useLocale() as ContentLocale;
  const { data } = useAttributes();
  const [deleting, setDeleting] = useState<ProductAttribute | null>(null);
  const sortable = can("attributes.update");

  const reorder = useMutation({
    mutationFn: (ids: number[]) => api("/attributes/reorder", { method: "POST", body: JSON.stringify({ ids }) }),
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
      queryClient.invalidateQueries({ queryKey: ATTRIBUTES_KEY });
    },
  });

  if (!data) return <PageSkeleton />;
  const move = (order: (number | string)[]) => {
    const ids = order.map(Number);
    queryClient.setQueryData<ProductAttribute[]>(ATTRIBUTES_KEY, (all) => ids.map((id) => all!.find((a) => a.id === id)!));
    reorder.mutate(ids);
  };
  const add = (
    <Button nativeButton={false} render={<Link href="/attributes/new" />}>
      <PlusIcon /> {t("add")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} actions={can("attributes.create") && add} />

      <div className="flex flex-col gap-3">
        <ListFrame>
          {data.length === 0 ? (
            <ListEmpty icon={SlidersHorizontalIcon} title={t("empty")} description={t("emptyText")} action={can("attributes.create") && add} />
          ) : (
            <SortableList ids={data.map((a) => a.id)} sortable={sortable} onMove={move}>
              {data.map((attribute) => {
                const Icon = ATTRIBUTE_TYPES.find((k) => k.type === attribute.type)!.icon;
                return (
                  <SortableRow key={attribute.id} id={attribute.id} sortable={sortable}>
                    {(handle) => (
                      <div className="flex items-center gap-3 px-3 py-2.5">
                        {handle}
                        <button type="button" onClick={() => router.push(`/attributes/${attribute.id}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                            <Icon className="size-4" />
                          </span>
                          <span className="flex min-w-0 flex-col gap-0.5">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="font-medium">
                                {pick(attribute.name, locale)}
                                {attribute.type === "number" && attribute.unit && <span className="text-muted-foreground">, {pick(attribute.unit, locale)}</span>}
                              </span>
                              <code className="type-meta rounded bg-muted px-1.5 py-0.5 font-mono">{attribute.code}</code>
                            </span>
                            <ValuesGlimpse attribute={attribute} locale={locale} />
                          </span>
                        </button>
                        <span className="hidden items-center gap-1.5 sm:flex">
                          <Badge variant="neutral">{t(`types.${attribute.type}.label`)}</Badge>
                          {attribute.is_filterable && (
                            <Hint label={t("filterable")}>
                              <FilterIcon className="size-4 text-muted-foreground" />
                            </Hint>
                          )}
                          {!attribute.is_visible && (
                            <Hint label={t("notVisible")}>
                              <EyeOffIcon className="size-4 text-muted-foreground" />
                            </Hint>
                          )}
                        </span>
                        <RowActions
                          actions={[
                            { label: tc("edit"), icon: PencilIcon, onSelect: () => router.push(`/attributes/${attribute.id}`) },
                            ...(can("attributes.delete") ? [{ label: tc("delete"), icon: Trash2Icon, onSelect: () => setDeleting(attribute), destructive: true }] : []),
                          ]}
                        />
                      </div>
                    )}
                  </SortableRow>
                );
              })}
            </SortableList>
          )}
        </ListFrame>
        {sortable && data.length > 1 && <p className="type-meta">{t("dragHint")}</p>}
      </div>

      <DeleteDialog
        target={deleting && `/attributes/${deleting.id}`}
        onClose={() => setDeleting(null)}
        title={t("deleteTitle", { name: deleting ? pick(deleting.name, locale) : "" })}
        description={t("deleteText")}
        invalidate={[[...ATTRIBUTES_KEY]]}
        success={t("deleted")}
      />
    </div>
  );
}

/** The first values by name, "+N" for the rest. */
function ValuesGlimpse({ attribute, locale }: { attribute: ProductAttribute; locale: ContentLocale }) {
  const t = useTranslations("attributes");
  if (attribute.type === "number") return <span className="type-meta">{t("types.number.hint")}</span>;
  if (attribute.values.length === 0) return <span className="type-meta">{t("noValues")}</span>;
  const shown = attribute.values.slice(0, 5);
  const rest = attribute.values.length - shown.length;

  return (
    <span className="flex flex-wrap items-center gap-1">
      <span className="type-meta truncate">{shown.map((value) => pick(value.name, locale)).join(", ")}</span>
      {rest > 0 && <span className="type-meta">+{rest}</span>}
    </span>
  );
}
