"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EyeIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import type { FieldErrors } from "@/components/form-fields";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import {
  ShowcaseAddressSection, ShowcaseLookSection, ShowcaseMainSection, ShowcaseSeoSections, ShowcaseTabs, type ShowcaseDraft, showcaseDraft, showcasePayload, useShowcaseTab,
} from "@/components/showcase-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { Tag, TagType } from "@/lib/api/types";
import { type ContentLocale, pick } from "@/lib/translations";
import { TAGS_KEY, TAG_SECTION, TAG_TYPES } from "../use-tags";

export function TagScreen({ id }: { id: string }) {
  const creating = id === "new";
  return (
    <RequirePermission permission={creating ? "tags.create" : "tags.view"}>
      <TagLoader id={creating ? null : Number(id)} />
    </RequirePermission>
  );
}

function TagLoader({ id }: { id: number | null }) {
  const requested = useSearchParams().get("type");
  const tag = useQuery({
    queryKey: [...TAGS_KEY, id],
    queryFn: async () => (await api<{ data: Tag }>(`/tags/${id}`)).data,
    enabled: id !== null,
  });
  if (id !== null && !tag.data) return <PageSkeleton />;
  const type = tag.data?.type ?? ((TAG_TYPES as readonly string[]).includes(requested ?? "") ? (requested as TagType) : "occasion");

  return <TagForm key={tag.data?.updated_at ?? "new"} tag={tag.data ?? null} type={type} />;
}

/** An occasion or a recipient collection: the same page as a category, minus the tree. */
function TagForm({ tag, type }: { tag: Tag | null; type: TagType }) {
  const t = useTranslations("tags");
  const ts = useTranslations("showcase");
  const tc = useTranslations("common");
  const can = useCan();
  const router = useRouter();
  const queryClient = useQueryClient();
  const locale = useLocale() as ContentLocale;
  const [draft, setDraft] = useState<ShowcaseDraft>(() => showcaseDraft(tag));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const tabs = useShowcaseTab(errors);
  const change = (patch: Partial<ShowcaseDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const editable = can(tag ? "tags.update" : "tags.create");
  const back = { href: `/tags?type=${type}`, label: t("title") };

  const save = useMutation({
    mutationFn: () =>
      api<{ data: Tag }>(tag ? `/tags/${tag.id}` : "/tags", {
        method: tag ? "PATCH" : "POST",
        body: JSON.stringify({ ...showcasePayload(draft), ...(tag ? {} : { type }) }),
      }),
    onSuccess: ({ data }) => {
      queryClient.invalidateQueries({ queryKey: TAGS_KEY, exact: true });
      queryClient.setQueryData([...TAGS_KEY, data.id], data);
      if (tag) toast.success(ts("saved"));
      else {
        toast.success(t("created"));
        router.replace(`/tags/${data.id}`);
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
    mutationFn: () => api(`/tags/${tag!.id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success(t("deleted"));
      queryClient.invalidateQueries({ queryKey: TAGS_KEY });
      router.replace(back.href);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
  });

  const submit = editable && (
    <Button type="submit" disabled={save.isPending}>
      {save.isPending ? tc("saving") : tag ? tc("save") : ts("create")}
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
        back={back}
        title={tag ? pick(tag.name, locale) : t(`new.${type}`)}
        meta={
          <>
            <Badge variant="neutral">{t(`types.${type}`)}</Badge>
            {tag && !tag.is_active && <Badge variant="neutral">{ts("hidden")}</Badge>}
          </>
        }
        actions={
          <>
            {tag?.is_active && (
              <Button variant="outline" nativeButton={false} render={<a href={tag.urls[locale]} target="_blank" rel="noreferrer" />}>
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
          <ShowcaseMainSection draft={draft} onChange={change} errors={errors} description={t(`mainHint.${type}`)} />
        )}
        {tabs.tab === "look" && (
          <ShowcaseLookSection
            page={tag}
            endpoint={tag && `/tags/${tag.id}`}
            draft={draft}
            onChange={change}
            editable={editable}
            onMedia={(data) => {
              queryClient.setQueryData([...TAGS_KEY, data.id], data);
              queryClient.invalidateQueries({ queryKey: TAGS_KEY, exact: true });
            }}
          />
        )}
        {tabs.tab === "seo" && (
          <>
            <ShowcaseAddressSection section={TAG_SECTION[type]} draft={draft} original={tag?.slug} onChange={change} errors={errors} />
            <ShowcaseSeoSections draft={draft} onChange={change} errors={errors} urls={tag?.urls} />
          </>
        )}
      </fieldset>

      <div className="flex items-center justify-end gap-2">
        {tag && can("tags.delete") && (
          <>
            <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
              {tc("delete")}
            </Button>
            <ConfirmDelete
              open={confirmDelete}
              onOpenChange={setConfirmDelete}
              title={t("deleteTitle", { name: pick(tag.name, locale) })}
              description={t("deleteText")}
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
