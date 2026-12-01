"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EyeIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { type FieldErrors, SelectField } from "@/components/form-fields";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import {
  ShowcaseAddressSection, ShowcaseLookSection, ShowcaseMainSection, ShowcaseSeoSections, ShowcaseTabs, type ShowcaseDraft, showcaseDraft, showcasePayload, useShowcaseTab,
} from "@/components/showcase-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { Category } from "@/lib/api/types";
import type { ContentLocale } from "@/lib/translations";
import { CATEGORIES_KEY, useCategories, useCategoryName } from "../use-categories";

export function CategoryScreen({ id }: { id: string }) {
  const creating = id === "new";
  return (
    <RequirePermission permission={creating ? "categories.create" : "categories.view"}>
      <CategoryLoader id={creating ? null : Number(id)} />
    </RequirePermission>
  );
}

function CategoryLoader({ id }: { id: number | null }) {
  const parent = useSearchParams().get("parent");
  const tree = useCategories();
  const category = useQuery({
    queryKey: [...CATEGORIES_KEY, id],
    queryFn: async () => (await api<{ data: Category }>(`/categories/${id}`)).data,
    enabled: id !== null,
  });

  if (!tree.data || (id !== null && !category.data)) return <PageSkeleton />;

  return <CategoryForm key={category.data?.updated_at ?? "new"} category={category.data ?? null} all={tree.data} parentId={parent ? Number(parent) : null} />;
}

/**
 * A category's page in the panel: what it is called and where it sits, how it looks on the storefront
 * (photo, banner, icon), its address and what search engines see. Photos are added once it is saved.
 */
function CategoryForm({ category, all, parentId }: { category: Category | null; all: Category[]; parentId: number | null }) {
  const t = useTranslations("categories");
  const ts = useTranslations("showcase");
  const tc = useTranslations("common");
  const can = useCan();
  const router = useRouter();
  const queryClient = useQueryClient();
  const name = useCategoryName();
  const uiLocale = useLocale() as ContentLocale;
  const [draft, setDraft] = useState<ShowcaseDraft>(() => showcaseDraft(category));
  const [parent, setParent] = useState<number | null>(category ? category.parent_id : parentId);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const tabs = useShowcaseTab(errors);
  const change = (patch: Partial<ShowcaseDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const editable = can(category ? "categories.update" : "categories.create");
  const hasChildren = !!category?.children_count;
  const parents = all.filter((c) => c.parent_id === null && c.id !== category?.id);

  const save = useMutation({
    mutationFn: () =>
      api<{ data: Category }>(category ? `/categories/${category.id}` : "/categories", {
        method: category ? "PATCH" : "POST",
        body: JSON.stringify({ ...showcasePayload(draft), parent_id: parent }),
      }),
    onSuccess: ({ data }) => {
      queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY, exact: true });
      queryClient.setQueryData([...CATEGORIES_KEY, data.id], data);
      if (category) toast.success(ts("saved"));
      else {
        toast.success(t("created"));
        router.replace(`/categories/${data.id}`);
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) {
        setErrors(error.errors);
        tabs.showErrors(error.errors);
        toast.error(ts("fixErrors"));
      } else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
    },
  });

  const remove = useMutation({
    mutationFn: () => api(`/categories/${category!.id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success(t("deleted"));
      queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY });
      router.replace("/categories");
    },
    onError: (error) => {
      setConfirmDelete(false);
      toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
    },
  });

  const submit = editable && (
    <Button type="submit" disabled={save.isPending}>
      {save.isPending ? tc("saving") : category ? tc("save") : ts("create")}
    </Button>
  );

  return (
    <form
      className="mx-auto flex w-full max-w-3xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        setErrors({});
        save.mutate();
      }}
    >
      <PageHeader
        back={{ href: "/categories", label: t("title") }}
        title={category ? name(category) : parent ? t("newSub") : t("new")}
        meta={
          category && (
            <>
              {!category.is_active && <Badge variant="neutral">{ts("hidden")}</Badge>}
              {category.parent_id && <Badge variant="neutral">{t("subcategoryOf", { name: name(all.find((c) => c.id === category.parent_id) ?? { name: {} }) })}</Badge>}
            </>
          )
        }
        actions={
          <>
            {category?.is_active && (
              <Button variant="outline" nativeButton={false} render={<a href={category.urls[uiLocale]} target="_blank" rel="noreferrer" />}>
                <EyeIcon /> {ts("openOnSite")}
              </Button>
            )}
            {submit}
          </>
        }
      >
        <ShowcaseTabs tabs={tabs} />
      </PageHeader>

      <fieldset disabled={!editable} className="contents">
        {tabs.tab === "main" && (
          <ShowcaseMainSection draft={draft} onChange={change} errors={errors} description={t("mainHint")} activeHint={t("activeHint")} homeToggle={parent === null}>
            <SelectField
              label={t("parent")}
              name="parent_id"
              value={parent === null ? "top" : String(parent)}
              onChange={(value) => setParent(value === "top" ? null : Number(value))}
              options={[{ value: "top", label: t("topLevel") }, ...parents.map((p) => ({ value: String(p.id), label: name(p) }))]}
              errors={errors}
              disabled={hasChildren || !editable}
              hint={hasChildren ? t("parentLocked") : t("parentHint")}
              className="sm:col-span-2"
            />
          </ShowcaseMainSection>
        )}
        {tabs.tab === "look" && (
          <ShowcaseLookSection
            page={category}
            endpoint={category && `/categories/${category.id}`}
            draft={draft}
            onChange={change}
            editable={editable}
            onMedia={(data) => {
              queryClient.setQueryData([...CATEGORIES_KEY, data.id], data);
              queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY, exact: true });
            }}
          />
        )}
        {tabs.tab === "seo" && (
          <>
            <ShowcaseAddressSection section="catalog" draft={draft} original={category?.slug} onChange={change} errors={errors} />
            <ShowcaseSeoSections draft={draft} onChange={change} errors={errors} urls={category?.urls} />
          </>
        )}
      </fieldset>

      <div className="flex items-center justify-end gap-2">
        {category && can("categories.delete") && (
          <>
            <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
              {tc("delete")}
            </Button>
            <ConfirmDelete
              open={confirmDelete}
              onOpenChange={setConfirmDelete}
              title={t("deleteTitle", { name: name(category) })}
              description={hasChildren ? t("deleteHasChildren") : t("deleteText")}
              pending={remove.isPending}
              onConfirm={() => remove.mutate()}
            />
          </>
        )}
        {submit}
      </div>
    </form>
  );
}
